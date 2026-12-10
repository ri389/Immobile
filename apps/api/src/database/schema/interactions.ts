import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  check,
  index,
  pgTable,
  primaryKey,
  text,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { createdAt, id, ts } from "./columns";
import { conversationStatusEnum, visitRequestStatusEnum, visitSlotProposerEnum } from "./enums";
import { listings } from "./catalog";
import { users } from "./users";

/** Favoris (M8). Un favori suit l'annonce, même expirée puis republiée (RG-FAV-01). */
export const favorites = pgTable(
  "favorites",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    listingId: uuid("listing_id")
      .notNull()
      .references(() => listings.id),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.listingId] }), index("favorites_listing_idx").on(t.listingId)],
);

/** Conversation client-vendeur, une par (annonce, client) (M9, 16.5-2). */
export const conversations = pgTable(
  "conversations",
  {
    id: id(),
    listingId: uuid("listing_id")
      .notNull()
      .references(() => listings.id),
    clientId: uuid("client_id")
      .notNull()
      .references(() => users.id),
    sellerId: uuid("seller_id")
      .notNull()
      .references(() => users.id),
    status: conversationStatusEnum("status").notNull().default("open"),
    lastMessageAt: ts("last_message_at"),
    /** Levée du masquage des coordonnées après une visite acceptée (RG-MSG-01). */
    phoneUnlocked: boolean("phone_unlocked").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("conversations_listing_client_uq").on(t.listingId, t.clientId),
    check("conversations_not_self_ck", sql`${t.clientId} <> ${t.sellerId}`),
    index("conversations_client_idx").on(t.clientId, t.lastMessageAt),
    index("conversations_seller_idx").on(t.sellerId, t.lastMessageAt),
  ],
);

export const messages = pgTable(
  "messages",
  {
    id: id(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id),
    senderId: uuid("sender_id")
      .notNull()
      .references(() => users.id),
    body: text("body").notNull(),
    wasMasked: boolean("was_masked").notNull().default(false),
    createdAt: createdAt(),
    readAt: ts("read_at"),
  },
  (t) => [
    check("messages_body_length_ck", sql`char_length(${t.body}) BETWEEN 1 AND 2000`),
    index("messages_conversation_created_idx").on(t.conversationId, t.createdAt),
  ],
);

/** Demandes de visite (M10). */
export const visitRequests = pgTable(
  "visit_requests",
  {
    id: id(),
    listingId: uuid("listing_id")
      .notNull()
      .references(() => listings.id),
    clientId: uuid("client_id")
      .notNull()
      .references(() => users.id),
    sellerId: uuid("seller_id")
      .notNull()
      .references(() => users.id),
    status: visitRequestStatusEnum("status").notNull().default("requested"),
    message: text("message"),
    sharePhone: boolean("share_phone").notNull().default(false),
    acceptedSlotId: uuid("accepted_slot_id").references((): AnyPgColumn => visitSlots.id),
    refusalReason: text("refusal_reason"),
    /** Annulation : qui (client ou vendeur), motif de la liste, précision libre. */
    cancelledBy: varchar("cancelled_by", { length: 10 }),
    cancelReason: varchar("cancel_reason", { length: 40 }),
    cancelNote: text("cancel_note"),
    createdAt: createdAt(),
    respondedAt: ts("responded_at"),
    expiresAt: ts("expires_at").notNull(),
  },
  (t) => [
    check("visit_requests_not_self_ck", sql`${t.clientId} <> ${t.sellerId}`),
    // Une seule demande active par (annonce, client) (RG-VIS-02).
    uniqueIndex("visit_requests_active_uq")
      .on(t.listingId, t.clientId)
      .where(sql`${t.status} IN ('requested', 'accepted', 'reschedule_proposed')`),
    index("visit_requests_seller_status_idx").on(t.sellerId, t.status),
    index("visit_requests_expires_idx").on(t.expiresAt).where(sql`${t.status} = 'requested'`),
  ],
);

/** Créneaux proposés ; la fenêtre de 24 h à 60 jours est contrôlée par l'application (RG-VIS-03). */
export const visitSlots = pgTable(
  "visit_slots",
  {
    id: id(),
    requestId: uuid("request_id")
      .notNull()
      .references((): AnyPgColumn => visitRequests.id),
    startsAt: ts("starts_at").notNull(),
    proposedBy: visitSlotProposerEnum("proposed_by").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("visit_slots_request_idx").on(t.requestId)],
);

/** Blocages entre utilisateurs (RG-MSG-03). */
export const blocks = pgTable(
  "blocks",
  {
    blockerId: uuid("blocker_id")
      .notNull()
      .references(() => users.id),
    blockedId: uuid("blocked_id")
      .notNull()
      .references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.blockerId, t.blockedId] }),
    check("blocks_not_self_ck", sql`${t.blockerId} <> ${t.blockedId}`),
  ],
);
