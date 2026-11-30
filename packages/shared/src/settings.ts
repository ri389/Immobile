/**
 * Paramètres configurables et valeurs par défaut (section 11.1).
 * Ils sont recopiés dans la table `settings` par le script d'amorçage et restent
 * modifiables par l'administration sans développement.
 */
export const DEFAULT_SETTINGS = {
  "listing.lifetimeDays": 60,
  "listing.expiryReminderDays": [7, 3],
  "listing.maxActive.unverified": 2,
  "listing.maxActive.verified": 50,
  "listing.photos.min": 3,
  "listing.photos.max": 20,
  "listing.photo.maxUploadBytes": 10 * 1024 * 1024,
  "listing.remoderationPriceChangePercent": 20,
  "visit.responseTimeoutHours": 72,
  "report.suspensionThreshold": 3,
  "auth.maxFailedLogins": 5,
  "message.retentionMonths": 24,
  "verification.documentRetentionMonths": 12,
  "location.publicBlurRadiusMeters": 300,
  "favorites.max": 200,
} as const;

export type SettingKey = keyof typeof DEFAULT_SETTINGS;
