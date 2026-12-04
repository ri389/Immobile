import { HttpStatus, Inject, Injectable, Logger } from "@nestjs/common";
import { DISPLAY_TIME_ZONE, type ModerationListing, type ModerationQuery, type ModerationStats } from "@immobile/shared";
import { and, asc, count, eq, isNull, sql } from "drizzle-orm";
import { apiError } from "../common/api-error";
import { DATABASE, type Database } from "../database/database.module";
import { auditLogs, listings, ownershipProofs, profiles, properties, users } from "../database/schema";
import { MailService } from "../mail/mail.service";
import { SettingsService } from "../settings/settings.service";
import { StorageService } from "../storage/storage.service";
import { ListingPublicService } from "./listing-public.service";
import { ListingReadService, type ListingRow } from "./listing-read.service";
import { MODERATION_SUSPENDED_FLAG } from "./listing-rules";
import { SellerListingsService } from "./seller-listings.service";

const DAY_MS = 86_400_000;

interface Actor {
  id: string;
  ip?: string;
}

/** File de modération des annonces et examen des justificatifs (M5, M13, M15). */
@Injectable()
export class ModerationService {
  private readonly logger = new Logger(ModerationService.name);

  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly read: ListingReadService,
    private readonly publicListings: ListingPublicService,
    private readonly sellerListings: SellerListingsService,
    private readonly settings: SettingsService,
    private readonly storage: StorageService,
    private readonly mail: MailService,
  ) {}

  private async find(id: string): Promise<ListingRow> {
    const row = await this.read.findById(id);
    if (!row || row.deletedAt) throw apiError(HttpStatus.NOT_FOUND, "listing_not_found", "Annonce introuvable.");
    return row;
  }

  private async sellerContact(sellerId: string) {
    const [seller] = await this.db
      .select({ email: users.email, locale: users.locale, displayName: profiles.displayName })
      .from(users)
      .leftJoin(profiles, eq(profiles.userId, users.id))
      .where(eq(users.id, sellerId));
    return { email: seller!.email, locale: seller!.locale, displayName: seller!.displayName ?? seller!.email.split("@")[0]! };
  }

  async toModeration(row: ListingRow): Promise<ModerationListing> {
    const [base, seller, contact, proofs] = await Promise.all([
      this.sellerListings.toSellerListing(row),
      this.publicListings.sellerPublic(row.sellerId),
      this.sellerContact(row.sellerId),
      this.db
        .select()
        .from(ownershipProofs)
        .where(eq(ownershipProofs.propertyId, row.propertyId))
        .orderBy(asc(ownershipProofs.createdAt)),
    ]);
    return {
      ...base,
      sellerId: row.sellerId,
      seller: { ...seller, email: contact.email },
      flags: row.reviewFlags,
      ownershipProofs: proofs.map((proof) => ({
        id: proof.id,
        docType: proof.docType,
        status: proof.status,
        createdAt: proof.createdAt.toISOString(),
        // Lien signé de 5 minutes, jamais indexé (section 7.6).
        url: this.storage.signedPrivateUrl(proof.storageKey),
      })),
    };
  }

  /** File d'attente : les plus anciennes d'abord. */
  async queue(query: ModerationQuery) {
    const where = and(eq(listings.status, query.status), isNull(listings.deletedAt));
    const [rows, [{ total }]] = await Promise.all([
      this.read
        .baseQuery()
        .where(where)
        .orderBy(asc(listings.statusChangedAt), asc(listings.createdAt))
        .limit(query.pageSize)
        .offset((query.page - 1) * query.pageSize),
      this.db.select({ total: count() }).from(listings).where(where),
    ]);
    return {
      items: await Promise.all((rows as ListingRow[]).map((row) => this.toModeration(row))),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  /**
   * Décisions par jour sur la période (journal d'audit), jours sans décision compris,
   * comptés dans le fuseau du Bénin : validées, refusées, retirées (suspendues ou supprimées).
   */
  async stats(days: number): Promise<ModerationStats> {
    const result = await this.db.execute<{ day: string; approved: number; refused: number; removed: number }>(sql`
      with period as (
        select generate_series(
          (now() at time zone ${DISPLAY_TIME_ZONE})::date - (${days}::int - 1),
          (now() at time zone ${DISPLAY_TIME_ZONE})::date,
          interval '1 day'
        )::date as day
      )
      select
        to_char(period.day, 'YYYY-MM-DD') as day,
        count(*) filter (where a.action = 'listing.approve')::int as approved,
        count(*) filter (where a.action = 'listing.reject')::int as refused,
        count(*) filter (where a.action in ('listing.suspend', 'listing.delete'))::int as removed
      from period
      left join ${auditLogs} a
        on (a.created_at at time zone ${DISPLAY_TIME_ZONE})::date = period.day
        and a.action in ('listing.approve', 'listing.reject', 'listing.suspend', 'listing.delete')
      group by period.day
      order by period.day`);
    const rows = result.rows.map((row) => ({ date: row.day, approved: row.approved, refused: row.refused, removed: row.removed }));
    const sum = (key: "approved" | "refused" | "removed") => rows.reduce((total, row) => total + row[key], 0);
    return { days: rows, totals: { approved: sum("approved"), refused: sum("refused"), removed: sum("removed") } };
  }

  async get(id: string) {
    return this.toModeration(await this.find(id));
  }

  private async audit(actor: Actor, action: string, entityType: string, entityId: string, before: unknown, after: unknown) {
    await this.db.insert(auditLogs).values({ actorId: actor.id, action, entityType, entityId, before, after, ip: actor.ip });
  }

  private assertStatus(row: ListingRow, allowed: string[]) {
    if (!allowed.includes(row.status)) {
      throw apiError(HttpStatus.CONFLICT, "invalid_transition", "Cette décision n'est pas possible dans l'état actuel de l'annonce.", {
        status: row.status,
      });
    }
  }

  async approve(id: string, actor: Actor) {
    const row = await this.find(id);
    this.assertStatus(row, ["pending"]);
    const now = new Date();
    const lifetimeDays = await this.settings.get("listing.lifetimeDays");
    await this.db
      .update(listings)
      .set({
        status: "published",
        statusChangedAt: now,
        publishedAt: row.publishedAt ?? now,
        confirmedAt: now,
        expiresAt: new Date(now.getTime() + lifetimeDays * DAY_MS),
        lastExpiryReminderDays: null,
        refusalReason: null,
        reviewFlags: row.reviewFlags.filter((flag) => flag !== "critical_change"),
      })
      .where(eq(listings.id, id));
    await this.audit(actor, "listing.approve", "listing", id, { status: row.status }, { status: "published" });
    const contact = await this.sellerContact(row.sellerId);
    await this.mail
      .sendListingApproved({ to: { email: contact.email, name: contact.displayName }, ...contact, title: row.title, slug: row.slug })
      .catch((error: unknown) => this.logger.error(`E-mail « annonce publiée » non envoyé : ${(error as Error).message}`));
    return this.get(id);
  }

  async reject(id: string, reason: string, actor: Actor) {
    const row = await this.find(id);
    this.assertStatus(row, ["pending"]);
    await this.db
      .update(listings)
      .set({ status: "refused", statusChangedAt: new Date(), refusalReason: reason })
      .where(eq(listings.id, id));
    await this.audit(actor, "listing.reject", "listing", id, { status: row.status }, { status: "refused", reason });
    const contact = await this.sellerContact(row.sellerId);
    await this.mail
      .sendListingRefused({
        to: { email: contact.email, name: contact.displayName },
        ...contact,
        title: row.title,
        listingId: row.id,
        reason,
      })
      .catch((error: unknown) => this.logger.error(`E-mail « annonce refusée » non envoyé : ${(error as Error).message}`));
    return this.get(id);
  }

  /** Suspension par la modération (litige, signalements) : le vendeur ne peut pas la lever. */
  async suspend(id: string, reason: string, actor: Actor) {
    const row = await this.find(id);
    this.assertStatus(row, ["pending", "published", "under_offer", "suspended"]);
    await this.db
      .update(listings)
      .set({
        status: "suspended",
        statusChangedAt: new Date(),
        reviewFlags: [...new Set([...row.reviewFlags, MODERATION_SUSPENDED_FLAG])],
      })
      .where(eq(listings.id, id));
    await this.audit(actor, "listing.suspend", "listing", id, { status: row.status }, { status: "suspended", reason });
    // Une suspension déjà en place (motif complété) ne renvoie pas d'e-mail.
    if (row.status !== "suspended") {
      const contact = await this.sellerContact(row.sellerId);
      await this.mail
        .sendListingSuspended({ to: { email: contact.email, name: contact.displayName }, ...contact, title: row.title, reason })
        .catch((error: unknown) => this.logger.error(`E-mail « annonce suspendue » non envoyé : ${(error as Error).message}`));
    }
    return this.get(id);
  }

  async reinstate(id: string, actor: Actor) {
    const row = await this.find(id);
    this.assertStatus(row, ["suspended"]);
    await this.db
      .update(listings)
      .set({
        status: "published",
        statusChangedAt: new Date(),
        reviewFlags: row.reviewFlags.filter((flag) => flag !== MODERATION_SUSPENDED_FLAG),
      })
      .where(eq(listings.id, id));
    await this.audit(actor, "listing.reinstate", "listing", id, { status: row.status }, { status: "published" });
    return this.get(id);
  }

  /**
   * Suppression par la modération (fraude, bien inexistant, contenu interdit) : suppression douce,
   * l'annonce disparaît partout mais reste en base pour l'audit. Le vendeur reçoit le motif.
   */
  async remove(id: string, reason: string, actor: Actor) {
    const row = await this.find(id);
    const now = new Date();
    await this.db.transaction(async (tx) => {
      await tx.update(listings).set({ deletedAt: now, statusChangedAt: now }).where(eq(listings.id, id));
      const [{ others }] = await tx
        .select({ others: count() })
        .from(listings)
        .where(and(eq(listings.propertyId, row.propertyId), isNull(listings.deletedAt)));
      if (others === 0) await tx.update(properties).set({ deletedAt: now }).where(eq(properties.id, row.propertyId));
    });
    await this.audit(actor, "listing.delete", "listing", id, { status: row.status }, { deleted: true, reason });
    const contact = await this.sellerContact(row.sellerId);
    await this.mail
      .sendListingRemoved({ to: { email: contact.email, name: contact.displayName }, ...contact, title: row.title, reason })
      .catch((error: unknown) => this.logger.error(`E-mail « annonce supprimée » non envoyé : ${(error as Error).message}`));
    return { id, deleted: true };
  }

  /** Décision sur un justificatif de propriété (niveau 2, section 7.13). */
  async reviewProof(proofId: string, decision: "approved" | "rejected", actor: Actor) {
    const [proof] = await this.db.select().from(ownershipProofs).where(eq(ownershipProofs.id, proofId));
    if (!proof) throw apiError(HttpStatus.NOT_FOUND, "proof_not_found", "Justificatif introuvable.");
    await this.db
      .update(ownershipProofs)
      .set({ status: decision, verifiedBy: actor.id, verifiedAt: new Date() })
      .where(eq(ownershipProofs.id, proofId));
    await this.audit(actor, `ownership_proof.${decision === "approved" ? "approve" : "reject"}`, "ownership_proof", proofId, { status: proof.status }, { status: decision });
    return { id: proofId, status: decision };
  }
}
