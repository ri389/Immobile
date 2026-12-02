/**
 * Valeurs de référence partagées entre le site, l'API et la base de données.
 * Les énumérations de la base (Drizzle pgEnum) sont construites à partir de ces
 * tableaux : les modifier impose une migration.
 */

export const BRAND_NAME = "ImmoBile";

/** Langues de l'interface (M17). Le français est la langue par défaut. */
export const LOCALES = ["fr", "en"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "fr";

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

/** Fuseau d'affichage (RG-GEN-06) : heure du Bénin, UTC+1 sans changement saisonnier. */
export const DISPLAY_TIME_ZONE = "Africa/Porto-Novo";

/** Devise unique au MVP (RG-GEN-07) : montants entiers en francs CFA. */
export const CURRENCY = "XOF" as const;

export const USER_STATUSES = ["pending", "active", "suspended", "deleted"] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

/** Rôles fonctionnels et d'administration (sections 4 et 7.18). */
export const ROLE_CODES = [
  "client",
  "seller",
  "moderator",
  "verifier",
  "support",
  "admin",
  "superadmin",
] as const;
export type RoleCode = (typeof ROLE_CODES)[number];

export const SELLER_TYPES = ["individual", "agent", "agency", "developer"] as const;
export type SellerType = (typeof SELLER_TYPES)[number];

/** Niveaux de vérification (M13) : 0 aucun, 1 identité, 2 propriété (annonce), 3 professionnel. */
export const VERIFICATION_LEVELS = [0, 1, 2, 3] as const;
export type VerificationLevel = (typeof VERIFICATION_LEVELS)[number];

export const VERIFICATION_REQUEST_STATUSES = [
  "submitted",
  "in_review",
  "needs_info",
  "approved",
  "rejected",
  "expired",
] as const;

export const VERIFICATION_DOCUMENT_TYPES = [
  "id_card",
  "passport",
  "selfie",
  "business_proof",
  "tax_id",
  "other",
] as const;

/** Justificatifs de propriété (liste à faire valider par un juriste, A-03). */
export const OWNERSHIP_PROOF_TYPES = [
  "land_title",
  "land_ownership_certificate",
  "sale_agreement",
  "resettlement_certificate",
  "occupancy_permit",
  "allocation_letter",
  "owner_mandate",
] as const;

export const OWNERSHIP_PROOF_STATUSES = ["pending", "approved", "rejected"] as const;

export const ZONE_LEVELS = ["department", "commune", "district", "neighborhood"] as const;
export type ZoneLevel = (typeof ZONE_LEVELS)[number];

export const PROPERTY_CATEGORIES = ["residential", "commercial", "office", "land"] as const;
export type PropertyCategory = (typeof PROPERTY_CATEGORIES)[number];

export const PROPERTY_CONDITIONS = ["new", "good", "to_refresh", "to_renovate"] as const;

export const TRANSACTION_TYPES = ["sale", "rent"] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

/** Cycle de vie d'une annonce (section 7.5). « closed » = louée ou vendue. */
export const LISTING_STATUSES = [
  "draft",
  "pending",
  "published",
  "refused",
  "suspended",
  "under_offer",
  "expired",
  "closed",
  "archived",
] as const;
export type ListingStatus = (typeof LISTING_STATUSES)[number];

/** Statuts pour lesquels une seule annonce par (bien, transaction) est autorisée (RG-GEN-04). */
export const ACTIVE_LISTING_STATUSES = ["pending", "published", "suspended", "under_offer"] as const;

export const MEDIA_KINDS = ["photo", "plan", "video_link"] as const;

export const CONVERSATION_STATUSES = ["open", "archived", "read_only"] as const;

export const VISIT_REQUEST_STATUSES = [
  "requested",
  "accepted",
  "refused",
  "reschedule_proposed",
  "done",
  "cancelled",
  "no_show",
  "expired",
] as const;

export const VISIT_SLOT_PROPOSERS = ["client", "seller"] as const;

export const REPORT_TARGET_TYPES = ["listing", "user", "conversation"] as const;
export const REPORT_REASONS = [
  "nonexistent_property",
  "scam_or_money_request",
  "misleading_price",
  "already_taken",
  "stolen_photos",
  "duplicate",
  "inappropriate_content",
  "harassment",
  "other",
] as const;
export const REPORT_STATUSES = ["open", "in_review", "upheld", "dismissed"] as const;

export const SANCTION_KINDS = ["warning", "suspension", "ban"] as const;
export const APPEAL_STATUSES = ["none", "pending", "upheld", "rejected"] as const;

export const BLOCKLIST_KINDS = ["phone", "id_number", "email"] as const;

export const CONSENT_KINDS = ["terms", "privacy", "marketing"] as const;

export const LISTING_EVENT_KINDS = ["view", "favorite", "contact", "visit_request"] as const;

export const NOTIFICATION_CATEGORIES = [
  "security",
  "listing",
  "message",
  "visit",
  "verification",
  "alert",
  "platform",
] as const;

/** Usages des jetons envoyés par e-mail (confirmation d'adresse, réinitialisation). */
export const EMAIL_TOKEN_PURPOSES = ["verify_email", "reset_password"] as const;
export type EmailTokenPurpose = (typeof EMAIL_TOKEN_PURPOSES)[number];
