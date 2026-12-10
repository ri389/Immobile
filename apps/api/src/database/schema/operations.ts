import { sql } from "drizzle-orm";
import {
  boolean,
  char,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { createdAt, id, ts, stampedAt } from "./columns";
import {
  appealStatusEnum,
  consentKindEnum,
  listingEventKindEnum,
  localeEnum,
  notificationCategoryEnum,
  reportReasonEnum,
  reportStatusEnum,
  reportTargetTypeEnum,
  sanctionKindEnum,
} from "./enums";
import { listings } from "./catalog";
import { users } from "./users";

/** Notifications dans l'application (M11). */
export const notifications = pgTable(
  "notifications",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    type: varchar("type", { length: 60 }).notNull(),
    payload: jsonb("payload").notNull().default({}),
    readAt: ts("read_at"),
    createdAt: createdAt(),
  },
  (t) => [index("notifications_user_read_idx").on(t.userId, t.readAt)],
);

/** Préférences par catégorie ; la sécurité reste toujours active (RG-NOT-01). */
export const notificationPreferences = pgTable(
  "notification_preferences",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    category: notificationCategoryEnum("category").notNull(),
    emailEnabled: boolean("email_enabled").notNull().default(true),
    pushEnabled: boolean("push_enabled").notNull().default(true),
  },
  (t) => [primaryKey({ columns: [t.userId, t.category] })],
);

export const pushSubscriptions = pgTable("push_subscriptions", {
  id: id(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id),
  endpoint: text("endpoint").notNull().unique(),
  keys: jsonb("keys").notNull(),
  userAgent: text("user_agent"),
  createdAt: createdAt(),
});

/** Signalements (M12). Un seul signalement ouvert par (auteur, cible). */
export const reports = pgTable(
  "reports",
  {
    id: id(),
    reporterId: uuid("reporter_id")
      .notNull()
      .references(() => users.id),
    targetType: reportTargetTypeEnum("target_type").notNull(),
    targetId: uuid("target_id").notNull(),
    reasonCode: reportReasonEnum("reason_code").notNull(),
    comment: text("comment"),
    attachmentKey: text("attachment_key"),
    status: reportStatusEnum("status").notNull().default("open"),
    handledBy: uuid("handled_by").references(() => users.id),
    decision: text("decision"),
    createdAt: createdAt(),
    handledAt: ts("handled_at"),
  },
  (t) => [
    uniqueIndex("reports_open_uq")
      .on(t.reporterId, t.targetType, t.targetId)
      .where(sql`${t.status} IN ('open', 'in_review')`),
    index("reports_target_idx").on(t.targetType, t.targetId),
    index("reports_status_idx").on(t.status, t.createdAt),
  ],
);

/** Sanctions : avertissement, suspension, bannissement (section 7.18). */
export const sanctions = pgTable(
  "sanctions",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    kind: sanctionKindEnum("kind").notNull(),
    reason: text("reason").notNull(),
    startsAt: ts("starts_at").notNull().defaultNow(),
    endsAt: ts("ends_at"),
    issuedBy: uuid("issued_by")
      .notNull()
      .references(() => users.id),
    appealStatus: appealStatusEnum("appeal_status").notNull().default("none"),
  },
  (t) => [index("sanctions_user_idx").on(t.userId)],
);

/**
 * Journal d'audit en ajout seul (RG-ADM-02). La migration 0002 installe un
 * déclencheur qui refuse toute modification ou suppression.
 */
export const auditLogs = pgTable(
  "audit_logs",
  {
    id: id(),
    actorId: uuid("actor_id").references(() => users.id),
    action: varchar("action", { length: 80 }).notNull(),
    entityType: varchar("entity_type", { length: 60 }).notNull(),
    entityId: uuid("entity_id"),
    before: jsonb("before"),
    after: jsonb("after"),
    ip: varchar("ip", { length: 45 }),
    createdAt: createdAt(),
  },
  (t) => [
    index("audit_logs_entity_idx").on(t.entityType, t.entityId),
    index("audit_logs_actor_idx").on(t.actorId, t.createdAt),
  ],
);

/** Événements bruts, purgés après agrégation (M14). Le visiteur est anonymisé (RG-STA-01). */
export const listingEvents = pgTable(
  "listing_events",
  {
    id: id(),
    listingId: uuid("listing_id")
      .notNull()
      .references(() => listings.id),
    kind: listingEventKindEnum("kind").notNull(),
    visitorHash: char("visitor_hash", { length: 64 }),
    occurredAt: stampedAt("occurred_at"),
  },
  (t) => [index("listing_events_listing_time_idx").on(t.listingId, t.occurredAt)],
);

export const listingDailyStats = pgTable(
  "listing_daily_stats",
  {
    listingId: uuid("listing_id")
      .notNull()
      .references(() => listings.id),
    day: date("day").notNull(),
    views: integer("views").notNull().default(0),
    uniques: integer("uniques").notNull().default(0),
    favorites: integer("favorites").notNull().default(0),
    contacts: integer("contacts").notNull().default(0),
    visitRequests: integer("visit_requests").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.listingId, t.day] })],
);

/** Paramètres de la section 11.1, modifiables sans développement. */
export const settings = pgTable("settings", {
  key: varchar("key", { length: 80 }).primaryKey(),
  value: jsonb("value").notNull(),
  updatedBy: uuid("updated_by").references(() => users.id),
  updatedAt: stampedAt("updated_at"),
});

/** Preuve horodatée des consentements (section 17.3). */
export const consents = pgTable(
  "consents",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    kind: consentKindEnum("kind").notNull(),
    version: varchar("version", { length: 20 }).notNull(),
    grantedAt: stampedAt("granted_at"),
    revokedAt: ts("revoked_at"),
  },
  (t) => [primaryKey({ columns: [t.userId, t.kind, t.version] })],
);

/** Messages du formulaire de contact : conservés pour que l'équipe les traite, même si l'e-mail échoue. */
export const contactMessages = pgTable(
  "contact_messages",
  {
    id: id(),
    userId: uuid("user_id").references(() => users.id),
    name: varchar("name", { length: 80 }).notNull(),
    email: varchar("email", { length: 254 }).notNull(),
    topic: varchar("topic", { length: 30 }).notNull(),
    message: text("message").notNull(),
    locale: localeEnum("locale").notNull().default("fr"),
    createdAt: createdAt(),
    handledAt: ts("handled_at"),
  },
  (t) => [index("contact_messages_created_idx").on(t.createdAt)],
);
