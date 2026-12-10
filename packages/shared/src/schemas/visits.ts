import { z } from "zod";

/** Demandes de visite (M10) : jusqu'à 3 créneaux, entre 24 h et 60 jours dans le futur (RG-VIS-03). */
export const VISIT_MAX_SLOTS = 3;
export const VISIT_MIN_HOURS_AHEAD = 24;
export const VISIT_MAX_DAYS_AHEAD = 60;

const slotsSchema = z
  .array(z.iso.datetime({ offset: true }))
  .min(1, "Proposez au moins un créneau.")
  .max(VISIT_MAX_SLOTS, `${VISIT_MAX_SLOTS} créneaux au plus.`)
  .refine((slots) => new Set(slots.map((slot) => new Date(slot).getTime())).size === slots.length, "Deux créneaux identiques.");

export const createVisitSchema = z.object({
  slots: slotsSchema,
  message: z.string().trim().max(1000).optional(),
  sharePhone: z.boolean().default(false),
});
export type CreateVisitInput = z.infer<typeof createVisitSchema>;

export const proposeVisitSlotsSchema = z.object({ slots: slotsSchema, message: z.string().trim().max(500).optional() });
export type ProposeVisitSlotsInput = z.infer<typeof proposeVisitSlotsSchema>;

/** `force` : accepter malgré une autre visite déjà acceptée au même moment (RG-VIS-04). */
export const acceptVisitSchema = z.object({ slotId: z.uuid(), force: z.boolean().default(false) });
export type AcceptVisitInput = z.infer<typeof acceptVisitSchema>;

export const refuseVisitSchema = z.object({ reason: z.string().trim().min(5).max(500) });
export type RefuseVisitInput = z.infer<typeof refuseVisitSchema>;

/**
 * Motifs d'annulation proposés dans une liste, selon qui annule. « other » exige une précision.
 * Les libellés servent à l'interface et aux e-mails envoyés à l'autre partie.
 */
export const VISIT_CANCEL_REASONS = {
  client: ["found_elsewhere", "not_available", "plans_changed", "not_matching", "other"],
  seller: ["no_longer_available", "not_available", "property_issue", "other"],
} as const;
export type VisitCancelReason =
  | (typeof VISIT_CANCEL_REASONS.client)[number]
  | (typeof VISIT_CANCEL_REASONS.seller)[number];

export const VISIT_CANCEL_REASON_LABELS: Record<VisitCancelReason, { fr: string; en: string }> = {
  found_elsewhere: { fr: "J’ai trouvé un autre bien", en: "I found another property" },
  not_available: { fr: "Je ne suis plus disponible à ce créneau", en: "I’m no longer available at this time" },
  plans_changed: { fr: "Mon projet a changé", en: "My plans have changed" },
  not_matching: { fr: "Le bien ne correspond plus à mes critères", en: "The property no longer fits what I need" },
  no_longer_available: { fr: "Le bien n’est plus disponible (loué ou vendu)", en: "The property is no longer available (rented or sold)" },
  property_issue: { fr: "Un empêchement sur place (travaux, accès…)", en: "A problem at the property (works, access…)" },
  other: { fr: "Autre motif", en: "Other reason" },
};

const ALL_CANCEL_REASONS = [...new Set([...VISIT_CANCEL_REASONS.client, ...VISIT_CANCEL_REASONS.seller])] as [
  VisitCancelReason,
  ...VisitCancelReason[],
];

export const cancelVisitSchema = z
  .object({
    reason: z.enum(ALL_CANCEL_REASONS, "Choisissez un motif d’annulation."),
    note: z.string().trim().max(500).optional(),
  })
  .refine((value) => value.reason !== "other" || (value.note?.length ?? 0) >= 5, {
    path: ["note"],
    message: "Précisez le motif (5 caractères au moins).",
  });
export type CancelVisitInput = z.infer<typeof cancelVisitSchema>;

/** Le créneau est-il dans la fenêtre autorisée (RG-VIS-03) ? */
export function isVisitSlotInWindow(startsAt: Date, now = new Date()): boolean {
  const delta = startsAt.getTime() - now.getTime();
  return delta >= VISIT_MIN_HOURS_AHEAD * 3_600_000 && delta <= VISIT_MAX_DAYS_AHEAD * 86_400_000;
}
