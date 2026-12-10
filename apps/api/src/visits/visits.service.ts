import { HttpStatus, Inject, Injectable, Logger } from "@nestjs/common";
import {
  isVisitSlotInWindow,
  VISIT_CANCEL_REASON_LABELS,
  VISIT_CANCEL_REASONS,
  type CancelVisitInput,
  type VisitCancelReason,
  type CreateVisitInput,
  type Locale,
  type VisitRequestDto,
  type VisitSummary,
} from "@immobile/shared";
import { and, asc, count, desc, eq, gte, inArray, lt, ne, or, sql } from "drizzle-orm";
import { apiError, isUniqueViolation } from "../common/api-error";
import { DATABASE, type Database } from "../database/database.module";
import { profiles, users, visitRequests, visitSlots } from "../database/schema";
import { ListingReadService, type ListingRow } from "../listings/listing-read.service";
import { MailService } from "../mail/mail.service";
import { SettingsService } from "../settings/settings.service";
import { formatSlot } from "../mail/templates/visit";

type RequestRow = typeof visitRequests.$inferSelect;
type SlotRow = typeof visitSlots.$inferSelect;
type Person = {
  email: string;
  locale: Locale;
  displayName: string;
  phone: string | null;
};

/** Statuts où la demande attend encore quelque chose (une seule par annonce et par client). */
const OPEN_STATUSES = ["requested", "reschedule_proposed"] as const;
/** Une même personne ne peut pas envoyer plus de 3 demandes par jour (RG-VIS-02). */
const DAILY_LIMIT = 3;
const HOUR_MS = 3_600_000;

/** Demandes de visite et rendez-vous (M10). */
@Injectable()
export class VisitsService {
  private readonly logger = new Logger(VisitsService.name);

  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly read: ListingReadService,
    private readonly settings: SettingsService,
    private readonly mail: MailService,
  ) {}

  /** RG-VIS-01 : sans réponse dans le délai, la demande expire (appliqué à chaque lecture). */
  private async expireStale() {
    await this.db
      .update(visitRequests)
      .set({ status: "expired" })
      .where(and(inArray(visitRequests.status, [...OPEN_STATUSES]), lt(visitRequests.expiresAt, new Date())));
  }

  private async person(userId: string): Promise<Person> {
    const [row] = await this.db
      .select({
        email: users.email,
        locale: users.locale,
        displayName: profiles.displayName,
        phone: profiles.phoneE164,
      })
      .from(users)
      .leftJoin(profiles, eq(profiles.userId, users.id))
      .where(eq(users.id, userId));
    if (!row) throw apiError(HttpStatus.NOT_FOUND, "user_not_found", "Utilisateur introuvable.");
    return {
      email: row.email,
      locale: row.locale,
      displayName: row.displayName ?? row.email.split("@")[0]!,
      phone: row.phone,
    };
  }

  private async slotsOf(requestIds: string[]): Promise<Map<string, SlotRow[]>> {
    const grouped = new Map<string, SlotRow[]>();
    if (requestIds.length === 0) return grouped;
    const rows = await this.db.select().from(visitSlots).where(inArray(visitSlots.requestId, requestIds)).orderBy(asc(visitSlots.startsAt));
    for (const row of rows) grouped.set(row.requestId, [...(grouped.get(row.requestId) ?? []), row]);
    return grouped;
  }

  private async toDtos(rows: RequestRow[], viewerId: string): Promise<VisitRequestDto[]> {
    const slots = await this.slotsOf(rows.map((row) => row.id));
    return Promise.all(
      rows.map(async (row) => {
        const role = row.sellerId === viewerId ? "seller" : "client";
        const [listing, other] = await Promise.all([this.read.findById(row.listingId), this.person(role === "seller" ? row.clientId : row.sellerId)]);
        const [card] = listing ? await this.read.toCards([listing]) : [];
        const accepted = row.status === "accepted" || row.status === "done";
        // Numéros : celui du vendeur après acceptation ; celui du client s'il a choisi de le partager.
        const phone = role === "client" ? (accepted ? other.phone : null) : row.sharePhone ? other.phone : null;
        return {
          id: row.id,
          status: row.status,
          role,
          listing: {
            id: row.listingId,
            slug: listing?.slug ?? "",
            title: listing?.title ?? "",
            cover: card?.cover ?? null,
            zonePath: card?.zonePath ?? [],
          },
          counterpart: { displayName: other.displayName, phone },
          message: row.message,
          sharePhone: row.sharePhone,
          slots: (slots.get(row.id) ?? []).map((slot) => ({
            id: slot.id,
            startsAt: slot.startsAt.toISOString(),
            proposedBy: slot.proposedBy,
          })),
          acceptedSlotId: row.acceptedSlotId,
          refusalReason: row.refusalReason,
          cancellation:
            row.status === "cancelled" && row.cancelledBy && row.cancelReason
              ? {
                  by: row.cancelledBy as "client" | "seller",
                  reason: row.cancelReason as VisitCancelReason,
                  note: row.cancelNote,
                }
              : null,
          createdAt: row.createdAt.toISOString(),
          respondedAt: row.respondedAt?.toISOString() ?? null,
          expiresAt: row.expiresAt.toISOString(),
          address:
            accepted && listing
              ? {
                  landmark: listing.landmark ?? "",
                  location: (listing.location as { lat: number; lng: number } | null) ?? null,
                }
              : null,
        } satisfies VisitRequestDto;
      }),
    );
  }

  private async find(id: string): Promise<RequestRow> {
    await this.expireStale();
    const [row] = await this.db.select().from(visitRequests).where(eq(visitRequests.id, id));
    if (!row) throw apiError(HttpStatus.NOT_FOUND, "visit_not_found", "Demande de visite introuvable.");
    return row;
  }

  private assert(condition: boolean, code: string, message: string, status = HttpStatus.CONFLICT) {
    if (!condition) throw apiError(status, code, message);
  }

  private checkSlots(slots: string[]): Date[] {
    const dates = slots.map((slot) => new Date(slot));
    if (dates.some((date) => !isVisitSlotInWindow(date))) {
      throw apiError(HttpStatus.BAD_REQUEST, "invalid_slot", "Chaque créneau doit se situer entre 24 h et 60 jours à partir de maintenant.");
    }
    return dates;
  }

  private async one(id: string, viewerId: string) {
    const [dto] = await this.toDtos([await this.find(id)], viewerId);
    return dto!;
  }

  private async listingOf(row: RequestRow): Promise<ListingRow> {
    const listing = await this.read.findById(row.listingId);
    if (!listing) throw apiError(HttpStatus.NOT_FOUND, "listing_not_found", "Annonce introuvable.");
    return listing;
  }

  private async notify(task: Promise<unknown>, label: string) {
    await task.catch((error: unknown) => this.logger.error(`E-mail « ${label} » non envoyé : ${(error as Error).message}`));
  }

  /** Le client demande une visite (jusqu'à 3 créneaux). */
  async create(clientId: string, listingId: string, input: CreateVisitInput) {
    const listing = await this.read.findById(listingId);
    if (!listing || listing.deletedAt) throw apiError(HttpStatus.NOT_FOUND, "listing_not_found", "Annonce introuvable.");
    this.assert(listing.status === "published", "listing_not_available", "Cette annonce ne reçoit plus de demandes de visite.");
    this.assert(listing.sellerId !== clientId, "own_listing", "Vous ne pouvez pas demander la visite de votre propre bien.");
    const dates = this.checkSlots(input.slots);
    await this.expireStale();

    const [{ today }] = await this.db
      .select({ today: count() })
      .from(visitRequests)
      .where(and(eq(visitRequests.clientId, clientId), gte(visitRequests.createdAt, new Date(Date.now() - 24 * HOUR_MS))));
    if (today >= DAILY_LIMIT) {
      throw apiError(HttpStatus.TOO_MANY_REQUESTS, "visit_daily_limit", "Vous avez déjà envoyé 3 demandes de visite aujourd'hui.");
    }

    const hours = await this.settings.get("visit.responseTimeoutHours");
    let requestId: string;
    try {
      requestId = await this.db.transaction(async (tx) => {
        const [request] = await tx
          .insert(visitRequests)
          .values({
            listingId,
            clientId,
            sellerId: listing.sellerId,
            message: input.message || null,
            sharePhone: input.sharePhone,
            expiresAt: new Date(Date.now() + hours * HOUR_MS),
          })
          .returning({ id: visitRequests.id });
        await tx.insert(visitSlots).values(
          dates.map((startsAt) => ({
            requestId: request!.id,
            startsAt,
            proposedBy: "client" as const,
          })),
        );
        return request!.id;
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw apiError(HttpStatus.CONFLICT, "visit_already_active", "Vous avez déjà une demande de visite en cours pour ce bien.");
      }
      throw error;
    }

    const [seller, client] = await Promise.all([this.person(listing.sellerId), this.person(clientId)]);
    await this.notify(
      this.mail.sendVisitRequested({
        to: { email: seller.email, name: seller.displayName },
        locale: seller.locale,
        displayName: seller.displayName,
        title: listing.title,
        other: client.displayName,
        slots: dates.map((date) => formatSlot(date, seller.locale)),
        message: input.message || null,
        hours,
        link: this.mail.siteLink(seller.locale, "/vendeur", {
          visite: requestId,
        }),
      }),
      "nouvelle demande de visite",
    );
    return this.one(requestId, clientId);
  }

  /** Demandes envoyées (client) ou reçues (vendeur) : celles qui attendent une action d'abord. */
  async list(userId: string, as: "client" | "seller") {
    await this.expireStale();
    const column = as === "seller" ? visitRequests.sellerId : visitRequests.clientId;
    const waiting = as === "seller" ? "requested" : "reschedule_proposed";
    const rows = await this.db
      .select()
      .from(visitRequests)
      .where(eq(column, userId))
      .orderBy(sql`(${visitRequests.status} = ${waiting}) desc`, desc(visitRequests.createdAt))
      .limit(100);
    return this.toDtos(rows, userId);
  }

  async summary(userId: string): Promise<VisitSummary> {
    await this.expireStale();
    const [row] = await this.db
      .select({
        sellerPending: sql<number>`count(*) filter (where ${visitRequests.sellerId} = ${userId} and ${visitRequests.status} = 'requested')::int`,
        clientToAnswer: sql<number>`count(*) filter (where ${visitRequests.clientId} = ${userId} and ${visitRequests.status} = 'reschedule_proposed')::int`,
      })
      .from(visitRequests)
      .where(or(eq(visitRequests.sellerId, userId), eq(visitRequests.clientId, userId)));
    return {
      sellerPending: row?.sellerPending ?? 0,
      clientToAnswer: row?.clientToAnswer ?? 0,
    };
  }

  /** Accepter un créneau : le vendeur (créneau du client) ou le client (créneau proposé par le vendeur). */
  async accept(userId: string, id: string, slotId: string, force: boolean) {
    const row = await this.find(id);
    const asSeller = row.sellerId === userId;
    this.assert(asSeller || row.clientId === userId, "visit_not_found", "Demande de visite introuvable.", HttpStatus.NOT_FOUND);
    const expected = asSeller ? "requested" : "reschedule_proposed";
    this.assert(row.status === expected, "invalid_transition", "Cette demande n'attend plus votre réponse.");
    const [slot] = await this.db
      .select()
      .from(visitSlots)
      .where(and(eq(visitSlots.id, slotId), eq(visitSlots.requestId, id)));
    this.assert(
      Boolean(slot) && slot!.proposedBy === (asSeller ? "client" : "seller"),
      "invalid_slot",
      "Ce créneau ne fait pas partie de la demande.",
      HttpStatus.BAD_REQUEST,
    );
    this.assert(slot!.startsAt > new Date(), "invalid_slot", "Ce créneau est déjà passé.", HttpStatus.BAD_REQUEST);

    // RG-VIS-04 : pas deux visites acceptées au même moment pour le vendeur, sauf confirmation explicite.
    if (!force) {
      const [clash] = await this.db
        .select({ id: visitRequests.id })
        .from(visitRequests)
        .innerJoin(visitSlots, eq(visitSlots.id, visitRequests.acceptedSlotId))
        .where(
          and(
            eq(visitRequests.sellerId, row.sellerId),
            eq(visitRequests.status, "accepted"),
            ne(visitRequests.id, id),
            eq(visitSlots.startsAt, slot!.startsAt),
          ),
        )
        .limit(1);
      if (clash) throw apiError(HttpStatus.CONFLICT, "slot_conflict", "Une autre visite est déjà prévue à ce moment.");
    }

    await this.db
      .update(visitRequests)
      .set({
        status: "accepted",
        acceptedSlotId: slotId,
        respondedAt: new Date(),
      })
      .where(eq(visitRequests.id, id));
    const listing = await this.listingOf(row);
    const [seller, client] = await Promise.all([this.person(row.sellerId), this.person(row.clientId)]);
    if (asSeller) {
      await this.notify(
        this.mail.sendVisitAccepted({
          to: { email: client.email, name: client.displayName },
          locale: client.locale,
          displayName: client.displayName,
          title: listing.title,
          other: seller.displayName,
          slots: [formatSlot(slot!.startsAt, client.locale)],
          landmark: listing.landmark ?? "",
          link: this.mail.siteLink(client.locale, "/mes-visites", {
            visite: id,
          }),
        }),
        "visite acceptée",
      );
    } else {
      await this.notify(
        this.mail.sendVisitConfirmedByClient({
          to: { email: seller.email, name: seller.displayName },
          locale: seller.locale,
          displayName: seller.displayName,
          title: listing.title,
          other: client.displayName,
          slots: [formatSlot(slot!.startsAt, seller.locale)],
          link: this.mail.siteLink(seller.locale, "/vendeur", { visite: id }),
        }),
        "visite confirmée par le client",
      );
    }
    return this.one(id, userId);
  }

  /** Le vendeur propose d'autres créneaux ; le client a de nouveau le délai de réponse pour choisir. */
  async propose(sellerId: string, id: string, slots: string[], message: string | undefined) {
    const row = await this.find(id);
    this.assert(row.sellerId === sellerId, "visit_not_found", "Demande de visite introuvable.", HttpStatus.NOT_FOUND);
    this.assert(row.status === "requested", "invalid_transition", "Cette demande n'attend plus votre réponse.");
    const dates = this.checkSlots(slots);
    const hours = await this.settings.get("visit.responseTimeoutHours");
    await this.db.transaction(async (tx) => {
      await tx.insert(visitSlots).values(
        dates.map((startsAt) => ({
          requestId: id,
          startsAt,
          proposedBy: "seller" as const,
        })),
      );
      await tx
        .update(visitRequests)
        .set({
          status: "reschedule_proposed",
          respondedAt: new Date(),
          expiresAt: new Date(Date.now() + hours * HOUR_MS),
        })
        .where(eq(visitRequests.id, id));
    });
    const listing = await this.listingOf(row);
    const [seller, client] = await Promise.all([this.person(row.sellerId), this.person(row.clientId)]);
    await this.notify(
      this.mail.sendVisitRescheduled({
        to: { email: client.email, name: client.displayName },
        locale: client.locale,
        displayName: client.displayName,
        title: listing.title,
        other: seller.displayName,
        slots: dates.map((date) => formatSlot(date, client.locale)),
        message: message || null,
        link: this.mail.siteLink(client.locale, "/mes-visites", { visite: id }),
      }),
      "nouveaux créneaux",
    );
    return this.one(id, sellerId);
  }

  async refuse(sellerId: string, id: string, reason: string) {
    const row = await this.find(id);
    this.assert(row.sellerId === sellerId, "visit_not_found", "Demande de visite introuvable.", HttpStatus.NOT_FOUND);
    this.assert(row.status === "requested", "invalid_transition", "Cette demande n'attend plus votre réponse.");
    await this.db
      .update(visitRequests)
      .set({
        status: "refused",
        refusalReason: reason,
        respondedAt: new Date(),
      })
      .where(eq(visitRequests.id, id));
    const listing = await this.listingOf(row);
    const [seller, client] = await Promise.all([this.person(row.sellerId), this.person(row.clientId)]);
    await this.notify(
      this.mail.sendVisitRefused({
        to: { email: client.email, name: client.displayName },
        locale: client.locale,
        displayName: client.displayName,
        title: listing.title,
        other: seller.displayName,
        slots: [],
        reason,
        link: this.mail.siteLink(client.locale, "/recherche", {
          transaction: listing.transaction,
        }),
      }),
      "visite refusée",
    );
    return this.one(id, sellerId);
  }

  /** Annulation par l'une ou l'autre partie, tant que la visite n'a pas eu lieu. */
  async cancel(userId: string, id: string, { reason, note }: CancelVisitInput) {
    const row = await this.find(id);
    const asSeller = row.sellerId === userId;
    this.assert(asSeller || row.clientId === userId, "visit_not_found", "Demande de visite introuvable.", HttpStatus.NOT_FOUND);
    this.assert(["requested", "reschedule_proposed", "accepted"].includes(row.status), "invalid_transition", "Cette visite ne peut plus être annulée.");
    const role = asSeller ? "seller" : "client";
    this.assert(
      (VISIT_CANCEL_REASONS[role] as readonly string[]).includes(reason),
      "invalid_cancel_reason",
      "Ce motif d'annulation n'est pas proposé pour votre rôle.",
      HttpStatus.UNPROCESSABLE_ENTITY,
    );
    await this.db
      .update(visitRequests)
      .set({
        status: "cancelled",
        cancelledBy: role,
        cancelReason: reason,
        cancelNote: note || null,
        respondedAt: new Date(),
      })
      .where(eq(visitRequests.id, id));
    const listing = await this.listingOf(row);
    const [me, other] = await Promise.all([this.person(userId), this.person(asSeller ? row.clientId : row.sellerId)]);
    await this.notify(
      this.mail.sendVisitCancelled({
        to: { email: other.email, name: other.displayName },
        locale: other.locale,
        displayName: other.displayName,
        title: listing.title,
        other: me.displayName,
        slots: [],
        reason: VISIT_CANCEL_REASON_LABELS[reason][other.locale],
        note: note || null,
        link: this.mail.siteLink(other.locale, asSeller ? "/mes-visites" : "/vendeur"),
      }),
      "visite annulée",
    );
    return this.one(id, userId);
  }
}
