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

/** Le créneau est-il dans la fenêtre autorisée (RG-VIS-03) ? */
export function isVisitSlotInWindow(startsAt: Date, now = new Date()): boolean {
  const delta = startsAt.getTime() - now.getTime();
  return delta >= VISIT_MIN_HOURS_AHEAD * 3_600_000 && delta <= VISIT_MAX_DAYS_AHEAD * 86_400_000;
}
