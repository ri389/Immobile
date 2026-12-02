import { pgEnum } from "drizzle-orm/pg-core";
import {
  APPEAL_STATUSES,
  BLOCKLIST_KINDS,
  CONSENT_KINDS,
  CONVERSATION_STATUSES,
  EMAIL_TOKEN_PURPOSES,
  LISTING_EVENT_KINDS,
  LISTING_STATUSES,
  LOCALES,
  MEDIA_KINDS,
  NOTIFICATION_CATEGORIES,
  OWNERSHIP_PROOF_STATUSES,
  OWNERSHIP_PROOF_TYPES,
  PROPERTY_CATEGORIES,
  PROPERTY_CONDITIONS,
  REPORT_REASONS,
  REPORT_STATUSES,
  REPORT_TARGET_TYPES,
  ROLE_CODES,
  SANCTION_KINDS,
  SELLER_TYPES,
  TRANSACTION_TYPES,
  USER_STATUSES,
  VERIFICATION_DOCUMENT_TYPES,
  VERIFICATION_REQUEST_STATUSES,
  VISIT_REQUEST_STATUSES,
  VISIT_SLOT_PROPOSERS,
  ZONE_LEVELS,
} from "@immobile/shared";

// Les valeurs viennent de @immobile/shared : une seule source pour le site, l'API et la base.
export const localeEnum = pgEnum("locale", LOCALES);
export const userStatusEnum = pgEnum("user_status", USER_STATUSES);
export const roleCodeEnum = pgEnum("role_code", ROLE_CODES);
export const sellerTypeEnum = pgEnum("seller_type", SELLER_TYPES);
export const verificationRequestStatusEnum = pgEnum(
  "verification_request_status",
  VERIFICATION_REQUEST_STATUSES,
);
export const verificationDocumentTypeEnum = pgEnum(
  "verification_document_type",
  VERIFICATION_DOCUMENT_TYPES,
);
export const ownershipProofTypeEnum = pgEnum("ownership_proof_type", OWNERSHIP_PROOF_TYPES);
export const ownershipProofStatusEnum = pgEnum("ownership_proof_status", OWNERSHIP_PROOF_STATUSES);
export const blocklistKindEnum = pgEnum("blocklist_kind", BLOCKLIST_KINDS);
export const zoneLevelEnum = pgEnum("zone_level", ZONE_LEVELS);
export const propertyCategoryEnum = pgEnum("property_category", PROPERTY_CATEGORIES);
export const propertyConditionEnum = pgEnum("property_condition", PROPERTY_CONDITIONS);
export const transactionTypeEnum = pgEnum("transaction_type", TRANSACTION_TYPES);
export const listingStatusEnum = pgEnum("listing_status", LISTING_STATUSES);
export const mediaKindEnum = pgEnum("media_kind", MEDIA_KINDS);
export const conversationStatusEnum = pgEnum("conversation_status", CONVERSATION_STATUSES);
export const visitRequestStatusEnum = pgEnum("visit_request_status", VISIT_REQUEST_STATUSES);
export const visitSlotProposerEnum = pgEnum("visit_slot_proposer", VISIT_SLOT_PROPOSERS);
export const reportTargetTypeEnum = pgEnum("report_target_type", REPORT_TARGET_TYPES);
export const reportReasonEnum = pgEnum("report_reason", REPORT_REASONS);
export const reportStatusEnum = pgEnum("report_status", REPORT_STATUSES);
export const sanctionKindEnum = pgEnum("sanction_kind", SANCTION_KINDS);
export const appealStatusEnum = pgEnum("appeal_status", APPEAL_STATUSES);
export const consentKindEnum = pgEnum("consent_kind", CONSENT_KINDS);
export const listingEventKindEnum = pgEnum("listing_event_kind", LISTING_EVENT_KINDS);
export const notificationCategoryEnum = pgEnum("notification_category", NOTIFICATION_CATEGORIES);
export const emailTokenPurposeEnum = pgEnum("email_token_purpose", EMAIL_TOKEN_PURPOSES);
