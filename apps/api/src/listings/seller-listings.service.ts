import { randomUUID } from "node:crypto";
import { HttpStatus, Inject, Injectable, Logger } from "@nestjs/common";
import {
  detectContactDetails,
  LISTING_DESCRIPTION_MIN,
  LISTING_TITLE_MAX,
  LISTING_TITLE_MIN,
  listingSlug,
  type ActivateSellerInput,
  type CreateListingInput,
  type ListingDraftInput,
  type ListingStatus,
  type SellerListing,
} from "@immobile/shared";
import { and, count, desc, eq, inArray, isNull, max, ne } from "drizzle-orm";
import { apiError, isUniqueViolation } from "../common/api-error";
import { DATABASE, type Database } from "../database/database.module";
import {
  amenities,
  listings,
  listingVersions,
  properties,
  propertyAmenities,
  propertyTypes,
  roles,
  sellerProfiles,
  userRoles,
} from "../database/schema";
import type { GeoPoint } from "../database/schema/columns";
import { SettingsService } from "../settings/settings.service";
import { ListingPublicService } from "./listing-public.service";
import { ListingReadService, type ListingRow } from "./listing-read.service";
import {
  ACTIVE_FOR_CAP,
  blurLocation,
  CRITICAL_MOVE_METERS,
  EDITABLE_STATUSES,
  INFORMATIONAL_FLAGS,
  metersBetween,
  missingFields,
  MODERATION_SUSPENDED_FLAG,
  PUBLISHED_LIKE,
  SELLER_TRANSITIONS,
  type SellerAction,
} from "./listing-rules";
import { ReviewFlagsService } from "./review-flags.service";
import { ZoneTreeService } from "./zone-tree.service";

const DAY_MS = 86_400_000;

/** Copie d'un objet sans certaines clés. */
function omit<T extends object, K extends keyof T>(source: T, keys: K[]): Omit<T, K> {
  const copy = { ...source };
  for (const key of keys) delete copy[key];
  return copy;
}
const ACTIVE_UNIQUE = "listings_active_property_transaction_uq";

const notFound = () => apiError(HttpStatus.NOT_FOUND, "listing_not_found", "Annonce introuvable.");

/** Publication et gestion des annonces par le vendeur (M5). */
@Injectable()
export class SellerListingsService {
  private readonly logger = new Logger(SellerListingsService.name);

  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly read: ListingReadService,
    private readonly publicListings: ListingPublicService,
    private readonly flagsService: ReviewFlagsService,
    private readonly settings: SettingsService,
    private readonly zones: ZoneTreeService,
  ) {}

  // ---------------------------------------------------------------- Mode vendeur

  /** « Je veux publier des annonces » (section 7.1, point 6) : profil vendeur et rôle « seller ». */
  async activateSeller(userId: string, input: ActivateSellerInput) {
    await this.db.transaction(async (tx) => {
      await tx
        .insert(sellerProfiles)
        .values({ userId, sellerType: input.sellerType, businessName: input.businessName ?? null })
        .onConflictDoNothing();
      const [seller] = await tx.select({ id: roles.id }).from(roles).where(eq(roles.code, "seller"));
      if (!seller) throw new Error("Rôle « seller » absent : lancez pnpm db:seed.");
      await tx.insert(userRoles).values({ userId, roleId: seller.id }).onConflictDoNothing();
    });
    return this.sellerProfile(userId);
  }

  async sellerProfile(userId: string) {
    const [profile] = await this.db
      .select({
        sellerType: sellerProfiles.sellerType,
        businessName: sellerProfiles.businessName,
        verificationLevel: sellerProfiles.verificationLevel,
      })
      .from(sellerProfiles)
      .where(eq(sellerProfiles.userId, userId));
    if (!profile) return null;
    const cap = await this.capFor(profile.verificationLevel);
    const [{ active }] = await this.db
      .select({ active: count() })
      .from(listings)
      .where(and(eq(listings.sellerId, userId), inArray(listings.status, [...ACTIVE_FOR_CAP]), isNull(listings.deletedAt)));
    return { ...profile, activeListings: active, maxActiveListings: cap };
  }

  private async requireSeller(userId: string) {
    const profile = await this.sellerProfile(userId);
    if (!profile) {
      throw apiError(HttpStatus.FORBIDDEN, "seller_mode_required", "Activez d'abord le mode vendeur pour publier des annonces.");
    }
    return profile;
  }

  /** RG-ANN-06 : 2 annonces actives sans vérification, 50 avec (paramétrable). */
  private capFor(verificationLevel: number) {
    return this.settings.get(verificationLevel >= 1 ? "listing.maxActive.verified" : "listing.maxActive.unverified");
  }

  // ---------------------------------------------------------------- Lecture

  private async owned(userId: string, listingId: string): Promise<ListingRow> {
    const row = await this.read.findById(listingId);
    if (!row || row.sellerId !== userId || row.deletedAt) throw notFound();
    return row;
  }

  private async photoCount(propertyId: string) {
    const media = await this.read.mediaFor([propertyId]);
    return (media.get(propertyId) ?? []).filter((m) => m.kind === "photo").length;
  }

  /** Vue vendeur : position exacte, champs manquants et avertissements. */
  async toSellerListing(row: ListingRow, warnings: string[] = []): Promise<SellerListing> {
    const detail = await this.publicListings.toDetail(row);
    const rest = omit(detail, ["seller", "available", "area", "distanceMeters", "propertyVerified"]);
    const minPhotos = await this.settings.get("listing.photos.min");
    return {
      ...rest,
      propertyId: row.propertyId,
      location: (row.location as GeoPoint | null) ?? null,
      refusalReason: row.refusalReason,
      expiresAt: row.expiresAt?.toISOString() ?? null,
      updatedAt: row.updatedAt.toISOString(),
      missing: missingFields(row, detail.media.filter((m) => m.kind === "photo").length, minPhotos),
      warnings: [...new Set([...warnings, ...row.reviewFlags.filter((flag) => flag === "duplicate_same_seller")])],
    };
  }

  async listMine(userId: string, status?: ListingStatus): Promise<SellerListing[]> {
    const rows = (await this.read
      .baseQuery()
      .where(
        and(eq(listings.sellerId, userId), isNull(listings.deletedAt), status ? eq(listings.status, status) : undefined),
      )
      .orderBy(desc(listings.updatedAt))) as ListingRow[];
    return Promise.all(rows.map((row) => this.toSellerListing(row)));
  }

  async getMine(userId: string, listingId: string) {
    return this.toSellerListing(await this.owned(userId, listingId));
  }

  // ---------------------------------------------------------------- Saisie

  private async assertReferences(input: ListingDraftInput) {
    if (input.typeCode !== undefined) {
      const [type] = await this.db
        .select({ code: propertyTypes.code })
        .from(propertyTypes)
        .where(and(eq(propertyTypes.code, input.typeCode), eq(propertyTypes.isActive, true)));
      if (!type) throw apiError(HttpStatus.BAD_REQUEST, "unknown_property_type", "Type de bien inconnu.");
    }
    if (input.zoneId !== undefined && !(await this.zones.isActive(input.zoneId))) {
      throw apiError(HttpStatus.BAD_REQUEST, "unknown_zone", "Zone inconnue.");
    }
    if (input.amenities?.length) {
      const known = await this.db
        .select({ code: amenities.code })
        .from(amenities)
        .where(and(inArray(amenities.code, input.amenities), eq(amenities.isActive, true)));
      const unknown = input.amenities.filter((code) => !known.some((k) => k.code === code));
      if (unknown.length) {
        throw apiError(HttpStatus.BAD_REQUEST, "unknown_amenity", "Équipement inconnu.", { amenities: unknown });
      }
    }
  }

  /** RG-ANN-05 : aucune coordonnée dans le titre ni la description. */
  private assertNoContactDetails(title: string, description: string) {
    const found = detectContactDetails(`${title}\n${description}`);
    if (found.length) {
      throw apiError(
        HttpStatus.BAD_REQUEST,
        "contact_details_forbidden",
        "Retirez les numéros, e-mails et liens du titre et de la description : le contact passe par Immobile.",
        { found },
      );
    }
  }

  /** Colonnes du bien et de l'annonce à mettre à jour, à partir d'une saisie partielle. */
  private async split(input: ListingDraftInput, current?: ListingRow) {
    const property: Partial<typeof properties.$inferInsert> = {};
    const listing: Partial<typeof listings.$inferInsert> = {};
    if (input.typeCode !== undefined) property.typeCode = input.typeCode;
    if (input.zoneId !== undefined) property.zoneId = input.zoneId;
    if (input.location !== undefined) {
      const previous = current?.location as GeoPoint | null | undefined;
      property.location = input.location;
      // Le cercle public n'est retiré au sort que si la position bouge vraiment.
      if (!previous || metersBetween(previous, input.location) > 1) {
        property.publicLocation = blurLocation(input.location, await this.settings.get("location.publicBlurRadiusMeters"));
      }
    }
    for (const key of ["landmark", "surfaceM2", "landSurfaceM2", "bedrooms", "bathrooms", "floor", "yearBuilt", "condition", "isFurnished"] as const) {
      if (input[key] !== undefined) (property as Record<string, unknown>)[key] = input[key];
    }
    for (const key of ["title", "description", "priceXof", "rentPeriod", "advanceMonths", "depositMonths", "agencyFeeXof", "negotiable"] as const) {
      if (input[key] !== undefined) (listing as Record<string, unknown>)[key] = input[key];
    }
    if (input.transaction !== undefined) listing.transaction = input.transaction;
    return { property, listing };
  }

  private async replaceAmenities(tx: Database, propertyId: string, codes: string[]) {
    await tx.delete(propertyAmenities).where(eq(propertyAmenities.propertyId, propertyId));
    if (codes.length) {
      await tx.insert(propertyAmenities).values([...new Set(codes)].map((amenityCode) => ({ propertyId, amenityCode })));
    }
  }

  /** Étape 1 de l'assistant : le brouillon existe dès le choix de la transaction et du type. */
  async create(userId: string, input: CreateListingInput): Promise<SellerListing> {
    await this.requireSeller(userId);
    await this.assertReferences(input);
    const { property, listing } = await this.split(input);
    const listingId = await this.db.transaction(async (tx) => {
      const [createdProperty] = await tx
        .insert(properties)
        .values({ ...property, sellerId: userId, typeCode: input.typeCode })
        .returning({ id: properties.id });
      const id = randomUUID();
      await tx.insert(listings).values({
        ...listing,
        id,
        propertyId: createdProperty!.id,
        sellerId: userId,
        transaction: input.transaction,
        rentPeriod: listing.rentPeriod ?? (input.transaction === "rent" ? "month" : null),
        title: listing.title ?? "",
        description: listing.description ?? "",
        status: "draft",
        slug: listingSlug("brouillon", id.slice(0, 8)),
      });
      if (input.amenities) await this.replaceAmenities(tx as unknown as Database, createdProperty!.id, input.amenities);
      return id;
    });
    return this.getMine(userId, listingId);
  }

  /**
   * Sauvegarde du brouillon ou modification d'une annonce en ligne. Sur une annonce publiée,
   * un changement critique (type, localisation, prix de plus de 20 %) la renvoie en modération (RG-ANN-02).
   */
  async update(userId: string, listingId: string, input: ListingDraftInput): Promise<SellerListing> {
    const row = await this.owned(userId, listingId);
    if (!EDITABLE_STATUSES.includes(row.status)) {
      throw apiError(
        HttpStatus.CONFLICT,
        "listing_not_editable",
        "Cette annonce n'est plus modifiable : republiez-la depuis votre historique.",
      );
    }
    if (input.transaction !== undefined && input.transaction !== row.transaction && !["draft", "refused"].includes(row.status)) {
      throw apiError(HttpStatus.BAD_REQUEST, "transaction_locked", "Le type de transaction ne change plus après la soumission.");
    }
    await this.assertReferences(input);

    const title = input.title ?? row.title;
    const description = input.description ?? row.description;
    const isLive = row.status !== "draft" && row.status !== "refused";
    if (isLive) {
      // Hors brouillon, la base impose ces longueurs : on l'explique avant qu'elle refuse.
      if (title.trim().length < LISTING_TITLE_MIN || title.trim().length > LISTING_TITLE_MAX) {
        throw apiError(HttpStatus.BAD_REQUEST, "invalid_title", `Le titre doit faire entre ${LISTING_TITLE_MIN} et ${LISTING_TITLE_MAX} caractères.`);
      }
      if (description.trim().length < LISTING_DESCRIPTION_MIN) {
        throw apiError(HttpStatus.BAD_REQUEST, "invalid_description", `La description doit faire au moins ${LISTING_DESCRIPTION_MIN} caractères.`);
      }
      if (input.title !== undefined || input.description !== undefined) this.assertNoContactDetails(title, description);
    }

    const { property, listing } = await this.split(input, row);
    let critical = false;
    if (PUBLISHED_LIKE.includes(row.status)) {
      const threshold = await this.settings.get("listing.remoderationPriceChangePercent");
      const moved =
        input.location !== undefined && row.location && metersBetween(row.location as GeoPoint, input.location) > CRITICAL_MOVE_METERS;
      const priceChange =
        input.priceXof !== undefined && row.priceXof
          ? (Math.abs(input.priceXof - row.priceXof) / row.priceXof) * 100
          : 0;
      critical =
        (input.typeCode !== undefined && input.typeCode !== row.typeCode) ||
        (input.zoneId !== undefined && input.zoneId !== row.zoneId) ||
        Boolean(moved) ||
        priceChange > threshold;
    }
    if (row.status === "refused") listing.status = "draft";
    if (critical) {
      listing.status = "pending";
      listing.statusChangedAt = new Date();
      listing.reviewFlags = [...new Set([...row.reviewFlags, "critical_change"])];
    }

    await this.db.transaction(async (tx) => {
      if (Object.keys(property).length) await tx.update(properties).set(property).where(eq(properties.id, row.propertyId));
      if (Object.keys(listing).length) await tx.update(listings).set(listing).where(eq(listings.id, row.id));
      if (input.amenities) await this.replaceAmenities(tx as unknown as Database, row.propertyId, input.amenities);
    });
    if (isLive) await this.snapshot(row.id, userId);
    return this.getMine(userId, listingId);
  }

  /** Version horodatée de l'annonce (RG-GEN-01, historique des versions). */
  async snapshot(listingId: string, changedBy: string | null) {
    const row = await this.read.findById(listingId);
    if (!row) return;
    const [{ latest }] = await this.db
      .select({ latest: max(listingVersions.version) })
      .from(listingVersions)
      .where(eq(listingVersions.listingId, listingId));
    const data = omit(row, ["location", "publicLocation"]);
    await this.db.insert(listingVersions).values({
      listingId,
      version: (latest ?? 0) + 1,
      snapshot: { ...data, location: row.location, amenities: await this.publicListings.amenityCodes(row.propertyId) },
      changedBy,
    });
  }

  // ---------------------------------------------------------------- Soumission

  /**
   * Étape 7 : soumission. Vérifie les champs obligatoires, l'absence de coordonnées et le plafond,
   * calcule les signaux de contrôle, puis met en modération ou publie directement (RG-ANN-01).
   */
  async submit(userId: string, listingId: string): Promise<SellerListing> {
    const seller = await this.requireSeller(userId);
    const row = await this.owned(userId, listingId);
    if (!["draft", "refused"].includes(row.status)) {
      throw apiError(HttpStatus.CONFLICT, "invalid_transition", "Seul un brouillon ou une annonce refusée peut être soumis.");
    }
    const missing = missingFields(row, await this.photoCount(row.propertyId), await this.settings.get("listing.photos.min"));
    if (missing.length) {
      throw apiError(HttpStatus.UNPROCESSABLE_ENTITY, "listing_incomplete", "Complétez l'annonce avant de la soumettre.", { missing });
    }
    this.assertNoContactDetails(row.title, row.description);

    const [{ active }] = await this.db
      .select({ active: count() })
      .from(listings)
      .where(
        and(
          eq(listings.sellerId, userId),
          ne(listings.id, row.id),
          inArray(listings.status, [...ACTIVE_FOR_CAP]),
          isNull(listings.deletedAt),
        ),
      );
    if (active >= seller.maxActiveListings) {
      throw apiError(
        HttpStatus.CONFLICT,
        "listing_limit_reached",
        seller.verificationLevel >= 1
          ? `Vous avez atteint le plafond de ${seller.maxActiveListings} annonces actives.`
          : `Sans vérification d'identité, vous pouvez avoir ${seller.maxActiveListings} annonces actives. Faites vérifier votre compte pour en publier davantage.`,
        { limit: seller.maxActiveListings },
      );
    }

    const { flags, warnings } = await this.flagsService.compute(row);
    const blocking = flags.filter((flag) => !INFORMATIONAL_FLAGS.has(flag));
    // Vendeur vérifié, déjà publié, sans signal : publication directe, contrôle a posteriori.
    const autoPublish = seller.verificationLevel >= 1 && !flags.includes("first_listing") && blocking.length === 0;
    const now = new Date();
    const lifetimeDays = await this.settings.get("listing.lifetimeDays");

    try {
      await this.db
        .update(listings)
        .set({
          status: autoPublish ? "published" : "pending",
          statusChangedAt: now,
          slug: listingSlug(row.title, row.id.slice(0, 8)),
          refusalReason: null,
          reviewFlags: flags,
          ...(autoPublish
            ? {
                publishedAt: row.publishedAt ?? now,
                confirmedAt: now,
                expiresAt: new Date(now.getTime() + lifetimeDays * DAY_MS),
                lastExpiryReminderDays: null,
              }
            : {}),
        })
        .where(eq(listings.id, row.id));
    } catch (error) {
      if (isUniqueViolation(error, ACTIVE_UNIQUE)) {
        throw apiError(
          HttpStatus.CONFLICT,
          "active_listing_exists",
          "Ce bien a déjà une annonce active pour ce type de transaction.",
        );
      }
      throw error;
    }
    await this.snapshot(row.id, userId);
    this.logger.log(`Annonce ${row.id} soumise : ${autoPublish ? "publiée" : "en modération"} (${flags.join(", ") || "aucun signal"}).`);
    return this.toSellerListing((await this.read.findById(row.id))!, warnings);
  }

  // ---------------------------------------------------------------- Cycle de vie

  async transition(userId: string, listingId: string, action: SellerAction): Promise<SellerListing> {
    const row = await this.owned(userId, listingId);
    const rule = SELLER_TRANSITIONS[action];
    if (!(rule.from as readonly string[]).includes(row.status)) {
      throw apiError(HttpStatus.CONFLICT, "invalid_transition", "Cette action n'est pas possible dans l'état actuel de l'annonce.", {
        status: row.status,
        action,
      });
    }
    if (action === "resume" && row.reviewFlags.includes(MODERATION_SUSPENDED_FLAG)) {
      throw apiError(HttpStatus.FORBIDDEN, "suspended_by_moderation", "Cette annonce a été suspendue par la modération : contactez l'équipe.");
    }

    const now = new Date();
    const changes: Partial<typeof listings.$inferInsert> = {};
    if (action === "confirm") {
      // « Toujours disponible » : 60 jours de plus ; une annonce expirée revient en ligne (RG-ANN-03).
      const lifetimeDays = await this.settings.get("listing.lifetimeDays");
      Object.assign(changes, {
        confirmedAt: now,
        expiresAt: new Date(now.getTime() + lifetimeDays * DAY_MS),
        lastExpiryReminderDays: null,
      });
      if (row.status === "expired") Object.assign(changes, { status: "published", statusChangedAt: now });
    } else {
      Object.assign(changes, { status: rule.to, statusChangedAt: now });
    }

    try {
      await this.db.update(listings).set(changes).where(eq(listings.id, row.id));
    } catch (error) {
      if (isUniqueViolation(error, ACTIVE_UNIQUE)) {
        throw apiError(HttpStatus.CONFLICT, "active_listing_exists", "Ce bien a déjà une autre annonce active pour ce type de transaction.");
      }
      throw error;
    }
    return this.getMine(userId, listingId);
  }

  /** RG-ANN-07 : republier un bien à partir de son historique, sans ressaisie. */
  async relist(userId: string, listingId: string): Promise<SellerListing> {
    await this.requireSeller(userId);
    const row = await this.owned(userId, listingId);
    if (!["closed", "archived", "expired"].includes(row.status)) {
      throw apiError(HttpStatus.CONFLICT, "invalid_transition", "Seule une annonce expirée, louée, vendue ou archivée peut être republiée.");
    }
    const id = randomUUID();
    await this.db.insert(listings).values({
      id,
      propertyId: row.propertyId,
      sellerId: userId,
      transaction: row.transaction,
      title: row.title,
      description: row.description,
      priceXof: row.priceXof,
      rentPeriod: row.rentPeriod,
      advanceMonths: row.advanceMonths,
      depositMonths: row.depositMonths,
      agencyFeeXof: row.agencyFeeXof,
      negotiable: row.negotiable,
      status: "draft",
      slug: listingSlug("brouillon", id.slice(0, 8)),
    });
    return this.getMine(userId, id);
  }

  /** Supprime un brouillon ou une annonce refusée (suppression logique, RG-GEN-02). */
  async remove(userId: string, listingId: string) {
    const row = await this.owned(userId, listingId);
    if (!["draft", "refused"].includes(row.status)) {
      throw apiError(HttpStatus.CONFLICT, "invalid_transition", "Archivez l'annonce au lieu de la supprimer.");
    }
    const now = new Date();
    await this.db.transaction(async (tx) => {
      await tx.update(listings).set({ deletedAt: now }).where(eq(listings.id, row.id));
      const [{ others }] = await tx
        .select({ others: count() })
        .from(listings)
        .where(and(eq(listings.propertyId, row.propertyId), isNull(listings.deletedAt)));
      if (others === 0) await tx.update(properties).set({ deletedAt: now }).where(eq(properties.id, row.propertyId));
    });
  }

  /** Lien « Toujours disponible » d'un e-mail de rappel (sans connexion). */
  async confirmFromReminder(listingId: string) {
    const row = await this.read.findById(listingId);
    if (!row || row.deletedAt) throw notFound();
    return this.transition(row.sellerId, listingId, "confirm");
  }
}
