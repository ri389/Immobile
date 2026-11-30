import { z } from "zod";
import { LOCALES } from "../constants";

export const localeSchema = z.enum(LOCALES);

export const uuidSchema = z.uuid();

/** Montant en francs CFA : entier strictement positif (RG-ANN-08, RG-GEN-07). */
export const priceXofSchema = z.coerce.number().int().positive().max(1_000_000_000_000);

/** Pagination simple, plafonnée pour protéger la base. */
export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});
export type Pagination = z.infer<typeof paginationSchema>;

/**
 * Premier filtre rapide (RG-GEO-01) : rectangle englobant du Bénin.
 * Il laisse passer des points de pays voisins proches de la frontière ; le
 * contrôle précis se fera côté base avec le polygone national (PostGIS).
 */
export const BENIN_BOUNDS = { minLat: 6.1, maxLat: 12.5, minLng: 0.7, maxLng: 3.9 } as const;

export const beninPointSchema = z
  .object({ lat: z.number(), lng: z.number() })
  .refine(
    ({ lat, lng }) =>
      lat >= BENIN_BOUNDS.minLat &&
      lat <= BENIN_BOUNDS.maxLat &&
      lng >= BENIN_BOUNDS.minLng &&
      lng <= BENIN_BOUNDS.maxLng,
    { message: "La position doit se trouver au Bénin." },
  );
