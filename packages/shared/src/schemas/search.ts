import { z } from "zod";
import { TRANSACTION_TYPES } from "../constants";
import { paginationSchema, priceXofSchema } from "./common";

export const SEARCH_SORTS = ["recent", "price_asc", "price_desc", "relevance"] as const;

/** Critères de recherche (M3). Reflétés dans l'URL (RG-REC-03). */
export const listingSearchSchema = paginationSchema
  .extend({
    transaction: z.enum(TRANSACTION_TYPES).optional(),
    zone: z.string().trim().max(100).optional(),
    type: z.string().trim().max(50).optional(),
    minPrice: priceXofSchema.optional(),
    maxPrice: priceXofSchema.optional(),
    minBedrooms: z.coerce.number().int().min(0).max(50).optional(),
    sort: z.enum(SEARCH_SORTS).default("relevance"),
  })
  .refine((v) => v.minPrice === undefined || v.maxPrice === undefined || v.minPrice <= v.maxPrice, {
    message: "Le prix minimum doit être inférieur ou égal au prix maximum.",
    path: ["minPrice"],
  });

export type ListingSearch = z.infer<typeof listingSearchSchema>;
