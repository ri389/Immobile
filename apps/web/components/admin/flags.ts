/** Signaux qui demandent un examen attentif ; les autres sont informatifs. */
export const SERIOUS_FLAGS = new Set(["fraud_keywords", "reused_photo", "duplicate_other_seller", "price_low", "zone_mismatch"]);

export const KNOWN_FLAGS = [
  "burst",
  "duplicate_other_seller",
  "duplicate_same_seller",
  "first_listing",
  "fraud_keywords",
  "price_high",
  "price_low",
  "reused_photo",
  "zone_mismatch",
  "critical_change",
  "moderation_suspended",
] as const;

export const isKnownFlag = (flag: string): flag is (typeof KNOWN_FLAGS)[number] => (KNOWN_FLAGS as readonly string[]).includes(flag);
