import { sql } from "drizzle-orm";
import {
  boolean,
  char,
  check,
  index,
  pgTable,
  primaryKey,
  smallint,
  text,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { createdAt, deletedAt, id, ts, updatedAt, stampedAt } from "./columns";
import { emailTokenPurposeEnum, localeEnum, roleCodeEnum, sellerTypeEnum, userStatusEnum } from "./enums";
import { zones } from "./catalog";

/** Comptes (M1). L'e-mail est unique sans tenir compte de la casse (RG-AUT-03). */
export const users = pgTable(
  "users",
  {
    id: id(),
    email: varchar("email", { length: 254 }).notNull(),
    passwordHash: text("password_hash").notNull(),
    status: userStatusEnum("status").notNull().default("pending"),
    locale: localeEnum("locale").notNull().default("fr"),
    emailVerifiedAt: ts("email_verified_at"),
    lastLoginAt: ts("last_login_at"),
    /** Échecs consécutifs et blocage progressif (RG-AUT-02). */
    failedLoginCount: smallint("failed_login_count").notNull().default(0),
    lockedUntil: ts("locked_until"),
    totpSecretEncrypted: text("totp_secret_encrypted"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [
    uniqueIndex("users_email_lower_uq").on(sql`lower(${t.email})`),
    check("users_email_lowercase_ck", sql`${t.email} = lower(${t.email})`),
  ],
);

/** Profil public et préférences (M2). Un profil par utilisateur. */
export const profiles = pgTable(
  "profiles",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id),
    displayName: varchar("display_name", { length: 80 }).notNull(),
    avatarKey: text("avatar_key"),
    /** Format E.164 (RG-PRO-01). Un numéro ne peut appartenir qu'à un profil. */
    phoneE164: varchar("phone_e164", { length: 16 }),
    phoneVerifiedAt: ts("phone_verified_at"),
    bio: varchar("bio", { length: 500 }),
    homeZoneId: uuid("home_zone_id").references(() => zones.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("profiles_phone_uq").on(t.phoneE164),
    check("profiles_phone_e164_ck", sql`${t.phoneE164} IS NULL OR ${t.phoneE164} ~ '^\\+[1-9][0-9]{6,14}$'`),
  ],
);

/** Capacité vendeur (D-01) et vendeurs gérés par l'équipe (M16). */
export const sellerProfiles = pgTable(
  "seller_profiles",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id),
    sellerType: sellerTypeEnum("seller_type").notNull().default("individual"),
    businessName: varchar("business_name", { length: 120 }),
    description: varchar("description", { length: 500 }),
    verificationLevel: smallint("verification_level").notNull().default(0),
    isManaged: boolean("is_managed").notNull().default(false),
    managedByStaffId: uuid("managed_by_staff_id").references(() => users.id),
    /** Preuve du consentement du propriétaire pour une annonce assistée (RG-ASS-01). */
    managedConsentKey: text("managed_consent_key"),
    claimedAt: ts("claimed_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check("seller_profiles_level_ck", sql`${t.verificationLevel} BETWEEN 0 AND 3`),
    check(
      "seller_profiles_managed_ck",
      sql`NOT ${t.isManaged} OR (${t.managedByStaffId} IS NOT NULL AND ${t.managedConsentKey} IS NOT NULL)`,
    ),
  ],
);

export const roles = pgTable("roles", {
  id: smallint("id").primaryKey(),
  code: roleCodeEnum("code").notNull().unique(),
});

export const userRoles = pgTable(
  "user_roles",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    roleId: smallint("role_id")
      .notNull()
      .references(() => roles.id),
    grantedBy: uuid("granted_by").references(() => users.id),
    grantedAt: stampedAt("granted_at"),
  },
  (t) => [primaryKey({ columns: [t.userId, t.roleId] })],
);

/** Sessions par appareil, jetons de renouvellement stockés hachés (section 17.1). */
export const sessions = pgTable(
  "sessions",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    refreshHash: text("refresh_hash").notNull(),
    /**
     * Empreinte précédente, acceptée quelques secondes après une rotation : deux onglets
     * qui renouvellent en même temps ne sont pas pris pour un vol de jeton.
     */
    previousRefreshHash: text("previous_refresh_hash"),
    rotatedAt: ts("rotated_at"),
    /** « Se souvenir de moi » : détermine la durée de la session et du cookie. */
    remember: boolean("remember").notNull().default(false),
    userAgent: text("user_agent"),
    ip: varchar("ip", { length: 45 }),
    createdAt: createdAt(),
    expiresAt: ts("expires_at").notNull(),
    revokedAt: ts("revoked_at"),
  },
  (t) => [index("sessions_user_idx").on(t.userId), index("sessions_expires_idx").on(t.expiresAt)],
);

/**
 * Jetons à usage unique envoyés par e-mail (confirmation d'adresse, mot de passe oublié).
 * Seule l'empreinte SHA-256 est stockée : une fuite de la base ne donne aucun lien valide.
 */
export const emailTokens = pgTable(
  "email_tokens",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    purpose: emailTokenPurposeEnum("purpose").notNull(),
    tokenHash: char("token_hash", { length: 64 }).notNull(),
    createdAt: createdAt(),
    expiresAt: ts("expires_at").notNull(),
    usedAt: ts("used_at"),
  },
  (t) => [
    uniqueIndex("email_tokens_hash_uq").on(t.tokenHash),
    index("email_tokens_user_purpose_idx").on(t.userId, t.purpose),
  ],
);
