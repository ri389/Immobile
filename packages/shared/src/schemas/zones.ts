import { z } from "zod";
import { ZONE_LEVELS } from "../constants";

export const zoneQuerySchema = z.object({
  q: z.string().trim().min(1).max(100).optional(),
  level: z.enum(ZONE_LEVELS).optional(),
  parentId: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type ZoneQuery = z.infer<typeof zoneQuerySchema>;

export const zoneSchema = z.object({
  id: z.uuid(),
  parentId: z.uuid().nullable(),
  level: z.enum(ZONE_LEVELS),
  slug: z.string(),
  nameFr: z.string(),
  nameEn: z.string(),
});
export type Zone = z.infer<typeof zoneSchema>;
