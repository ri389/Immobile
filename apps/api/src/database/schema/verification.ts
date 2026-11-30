import { sql } from "drizzle-orm";
import {
  char,
  index,
  pgTable,
  smallint,
  text,
  uniqueIndex,
  uuid,
  varchar,
  check,
} from "drizzle-orm/pg-core";
import { createdAt, id, ts, stampedAt } from "./columns";
import {
  blocklistKindEnum,
  ownershipProofStatusEnum,
  ownershipProofTypeEnum,
  verificationDocumentTypeEnum,
  verificationRequestStatusEnum,
} from "./enums";
import { users } from "./users";
import { properties } from "./catalog";

/** Dossiers de vérification des vendeurs (M13). */
export const verificationRequests = pgTable(
  "verification_requests",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    levelRequested: smallint("level_requested").notNull(),
    status: verificationRequestStatusEnum("status").notNull().default("submitted"),
    submittedAt: stampedAt("submitted_at"),
    reviewedBy: uuid("reviewed_by").references(() => users.id),
    reviewedAt: ts("reviewed_at"),
    rejectReasonCode: varchar("reject_reason_code", { length: 50 }),
    expiresAt: ts("expires_at"),
  },
  (t) => [
    check("verification_requests_level_ck", sql`${t.levelRequested} IN (1, 3)`),
    // Une seule demande en cours par utilisateur et par niveau.
    uniqueIndex("verification_requests_open_uq")
      .on(t.userId, t.levelRequested)
      .where(sql`${t.status} IN ('submitted', 'in_review', 'needs_info')`),
  ],
);

/**
 * Pièces justificatives : seule la clé de l'objet chiffré dans l'espace privé est
 * stockée (contrainte 16.5-8). Purge automatique à `purge_after` (RG-VER-02).
 */
export const verificationDocuments = pgTable(
  "verification_documents",
  {
    id: id(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => verificationRequests.id),
    docType: verificationDocumentTypeEnum("doc_type").notNull(),
    storageKey: text("storage_key").notNull(),
    sha256: char("sha256", { length: 64 }),
    createdAt: createdAt(),
    purgeAfter: ts("purge_after").notNull(),
  },
  (t) => [index("verification_documents_purge_idx").on(t.purgeAfter)],
);

/** Justificatifs de propriété, rattachés au bien (niveau 2). */
export const ownershipProofs = pgTable("ownership_proofs", {
  id: id(),
  propertyId: uuid("property_id")
    .notNull()
    .references(() => properties.id),
  docType: ownershipProofTypeEnum("doc_type").notNull(),
  storageKey: text("storage_key").notNull(),
  status: ownershipProofStatusEnum("status").notNull().default("pending"),
  verifiedBy: uuid("verified_by").references(() => users.id),
  verifiedAt: ts("verified_at"),
  createdAt: createdAt(),
});

/** Liste noire des identifiants de comptes bannis : seules des empreintes sont stockées. */
export const blocklistIdentifiers = pgTable(
  "blocklist_identifiers",
  {
    id: id(),
    kind: blocklistKindEnum("kind").notNull(),
    valueHash: char("value_hash", { length: 64 }).notNull(),
    reason: text("reason"),
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("blocklist_identifiers_uq").on(t.kind, t.valueHash)],
);
