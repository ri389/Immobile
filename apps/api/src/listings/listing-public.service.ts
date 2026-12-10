import { createHash } from "node:crypto";
import { GoneException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import type { ListingDetail, SellerPublic, SellerType, VerificationLevel } from "@immobile/shared";
import { and, asc, eq, gt, sql } from "drizzle-orm";
import { authSecret, ENV, type Env } from "../config/env";
import { DATABASE, type Database } from "../database/database.module";
import {
  amenities,
  listingEvents,
  listings,
  ownershipProofs,
  profiles,
  propertyAmenities,
  sellerProfiles,
  users,
} from "../database/schema";
import { MODERATION_ROLES } from "../auth/roles.guard";
import type { AccessClaims } from "../auth/tokens";
import { ListingReadService, SEARCHABLE_STATUSES, type ListingRow } from "./listing-read.service";

/** Statuts dont la fiche reste consultable par tous, avec la mention « plus disponible » (M4). */
const ARCHIVED_PUBLIC_STATUSES = ["closed", "expired", "archived"];
/** Robots, aperçus de liens (WhatsApp, Facebook…) : leurs visites ne comptent pas (RG-CON-03). */
const BOT_USER_AGENT = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|curl|wget|python|headless/i;

const notFound = () =>
  new NotFoundException({ statusCode: 404, error: "Not Found", code: "listing_not_found", message: "Annonce introuvable." });

/** Fiche publique (M4) et compteur de vues. */
@Injectable()
export class ListingPublicService {
  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(DATABASE) private readonly db: Database,
    private readonly read: ListingReadService,
  ) {}

  private canSeeHidden(row: ListingRow, claims: AccessClaims | null) {
    if (!claims) return false;
    return claims.sub === row.sellerId || claims.roles.some((role) => (MODERATION_ROLES as string[]).includes(role));
  }

  async sellerPublic(sellerId: string): Promise<SellerPublic> {
    const [seller] = await this.db
      .select({
        id: users.id,
        displayName: profiles.displayName,
        sellerType: sellerProfiles.sellerType,
        businessName: sellerProfiles.businessName,
        verificationLevel: sellerProfiles.verificationLevel,
        memberSince: users.createdAt,
      })
      .from(sellerProfiles)
      .innerJoin(users, eq(users.id, sellerProfiles.userId))
      .leftJoin(profiles, eq(profiles.userId, users.id))
      .where(eq(sellerProfiles.userId, sellerId));
    return {
      id: seller!.id,
      // Jamais le début de l'adresse e-mail : elle reste privée.
      displayName: seller!.displayName ?? seller!.businessName ?? "Vendeur",
      sellerType: seller!.sellerType as SellerType,
      businessName: seller!.businessName,
      verificationLevel: seller!.verificationLevel as VerificationLevel,
      memberSince: seller!.memberSince.toISOString(),
    };
  }

  async amenityCodes(propertyId: string): Promise<string[]> {
    const rows = await this.db
      .select({ code: propertyAmenities.amenityCode })
      .from(propertyAmenities)
      .innerJoin(amenities, eq(amenities.code, propertyAmenities.amenityCode))
      .where(eq(propertyAmenities.propertyId, propertyId))
      .orderBy(asc(amenities.position));
    return rows.map((row) => row.code);
  }

  /** Construit la fiche complète à partir d'une ligne (aussi utilisé par les vues vendeur). */
  async toDetail(row: ListingRow): Promise<ListingDetail> {
    const [card] = await this.read.toCards([row]);
    const [mediaByProperty, amenityList, seller, [approvedProof]] = await Promise.all([
      this.read.mediaFor([row.propertyId]),
      this.amenityCodes(row.propertyId),
      this.sellerPublic(row.sellerId),
      this.db
        .select({ id: ownershipProofs.id })
        .from(ownershipProofs)
        .where(and(eq(ownershipProofs.propertyId, row.propertyId), eq(ownershipProofs.status, "approved")))
        .limit(1),
    ]);
    return {
      ...card!,
      description: row.description,
      advanceMonths: row.advanceMonths,
      depositMonths: row.depositMonths,
      agencyFeeXof: row.agencyFeeXof,
      floor: row.floor,
      yearBuilt: row.yearBuilt,
      condition: row.condition,
      landmark: row.landmark ?? "",
      amenities: amenityList,
      media: (mediaByProperty.get(row.propertyId) ?? []).map((m) => this.read.toMediaDto(m)),
      seller,
      viewCount: row.viewCount,
      available: (SEARCHABLE_STATUSES as readonly string[]).includes(row.status),
      propertyVerified: Boolean(approvedProof),
    };
  }

  /**
   * Fiche publique. Une annonce non publiée n'existe que pour son vendeur et la modération
   * (RG-CON-04, 404 sinon) ; une annonce expirée, louée ou archivée reste consultable avec
   * `available: false` ; une annonce supprimée répond 410.
   */
  async detail(slug: string, claims: AccessClaims | null): Promise<ListingDetail> {
    const [row] = (await this.read.baseQuery().where(eq(listings.slug, slug))) as ListingRow[];
    if (!row) throw notFound();
    const privileged = this.canSeeHidden(row, claims);
    if (row.deletedAt && !privileged) {
      throw new GoneException({ statusCode: 410, error: "Gone", code: "listing_removed", message: "Cette annonce a été retirée." });
    }
    const publiclyVisible =
      row.sellerStatus === "active" &&
      ((SEARCHABLE_STATUSES as readonly string[]).includes(row.status) || ARCHIVED_PUBLIC_STATUSES.includes(row.status));
    if (!publiclyVisible && !privileged) throw notFound();
    return this.toDetail(row);
  }

  /** RG-CON-03 : une vue par visiteur et par 24 h, hors vendeur et robots. Renvoie vrai si comptée. */
  async recordView(
    listingId: string,
    visitor: { ip?: string; userAgent?: string },
    claims: AccessClaims | null,
  ): Promise<boolean> {
    if (!visitor.userAgent || BOT_USER_AGENT.test(visitor.userAgent)) return false;
    const [listing] = await this.db
      .select({ sellerId: listings.sellerId, status: listings.status })
      .from(listings)
      .where(eq(listings.id, listingId));
    if (!listing || !(SEARCHABLE_STATUSES as readonly string[]).includes(listing.status)) return false;
    if (claims?.sub === listing.sellerId) return false;

    // Visiteur anonymisé : empreinte du compte ou de l'adresse IP et du navigateur, jamais stockés en clair.
    const identity = claims ? `user:${claims.sub}` : `anon:${visitor.ip ?? ""}:${visitor.userAgent}`;
    const visitorHash = createHash("sha256").update(`${authSecret(this.env)}:${identity}`).digest("hex");

    return this.db.transaction(async (tx) => {
      // Verrou par annonce et visiteur : deux requêtes simultanées ne comptent qu'une fois.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${listingId + visitorHash}))`);
      const [recent] = await tx
        .select({ id: listingEvents.id })
        .from(listingEvents)
        .where(
          and(
            eq(listingEvents.listingId, listingId),
            eq(listingEvents.kind, "view"),
            eq(listingEvents.visitorHash, visitorHash),
            gt(listingEvents.occurredAt, sql`now() - interval '24 hours'`),
          ),
        )
        .limit(1);
      if (recent) return false;
      await tx.insert(listingEvents).values({ listingId, kind: "view", visitorHash });
      await tx
        .update(listings)
        .set({ viewCount: sql`${listings.viewCount} + 1` })
        .where(eq(listings.id, listingId));
      return true;
    });
  }
}
