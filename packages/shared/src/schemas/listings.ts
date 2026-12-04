import { z } from "zod";
import {
  LISTING_STATUSES,
  OWNERSHIP_PROOF_TYPES,
  PROPERTY_CATEGORIES,
  PROPERTY_CONDITIONS,
  SELLER_TYPES,
  TRANSACTION_TYPES,
} from "../constants";
import { beninPointSchema, priceXofSchema } from "./common";

/** Périodicité du loyer : mensuelle dans la grande majorité des cas, annuelle pour certains locaux. */
export const RENT_PERIODS = ["month", "year"] as const;
export type RentPeriod = (typeof RENT_PERIODS)[number];

export const LISTING_TITLE_MIN = 30;
export const LISTING_TITLE_MAX = 100;
export const LISTING_DESCRIPTION_MIN = 50;
export const LISTING_DESCRIPTION_MAX = 5000;
export const LANDMARK_MAX = 200;

const count = (max: number) => z.number().int().min(0).max(max);

/**
 * Saisie d'une annonce (assistant en 7 étapes, section 7.5). Tous les champs sont facultatifs :
 * le brouillon est sauvegardé au fil de l'eau ; les champs obligatoires sont vérifiés à la soumission.
 * `null` efface une valeur.
 */
export const listingDraftSchema = z
  .object({
    transaction: z.enum(TRANSACTION_TYPES),
    typeCode: z.string().trim().min(1).max(40),
    zoneId: z.uuid(),
    location: beninPointSchema,
    landmark: z.string().trim().min(1).max(LANDMARK_MAX),
    surfaceM2: z.number().positive().max(1_000_000).nullable(),
    landSurfaceM2: z.number().positive().max(100_000_000).nullable(),
    bedrooms: count(50).nullable(),
    bathrooms: count(50).nullable(),
    floor: z.number().int().min(-5).max(100).nullable(),
    yearBuilt: z.number().int().min(1850).max(2100).nullable(),
    condition: z.enum(PROPERTY_CONDITIONS).nullable(),
    isFurnished: z.boolean().nullable(),
    amenities: z.array(z.string().trim().min(1).max(40)).max(40),
    title: z.string().trim().max(LISTING_TITLE_MAX),
    description: z.string().trim().max(LISTING_DESCRIPTION_MAX),
    priceXof: z.number().int().positive().max(1_000_000_000_000),
    rentPeriod: z.enum(RENT_PERIODS).nullable(),
    advanceMonths: count(36).nullable(),
    depositMonths: count(36).nullable(),
    agencyFeeXof: z.number().int().min(0).max(1_000_000_000_000).nullable(),
    negotiable: z.boolean(),
  })
  .partial();
export type ListingDraftInput = z.infer<typeof listingDraftSchema>;

/** Étape 1 : transaction et type de bien suffisent pour créer le brouillon. */
export const createListingSchema = listingDraftSchema.required({ transaction: true, typeCode: true });
export type CreateListingInput = z.infer<typeof createListingSchema>;

export const reasonSchema = z.object({ reason: z.string().trim().min(5).max(1000) });
export type ReasonInput = z.infer<typeof reasonSchema>;

export const activateSellerSchema = z.object({
  sellerType: z.enum(SELLER_TYPES).default("individual"),
  businessName: z.string().trim().min(2).max(120).optional(),
});
export type ActivateSellerInput = z.infer<typeof activateSellerSchema>;

/** Lien vidéo externe (MVP : YouTube ou Vimeo, section 7.6). */
export const videoLinkSchema = z.object({
  url: z
    .url()
    .max(300)
    .refine((url) => /^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be|vimeo\.com)\//.test(url), {
      message: "Seuls les liens YouTube ou Vimeo sont acceptés.",
    }),
});

export const mediaOrderSchema = z.object({ mediaIds: z.array(z.uuid()).min(1).max(40) });

export const mediaAltSchema = z.object({
  altFr: z.string().trim().max(200).nullable().optional(),
  altEn: z.string().trim().max(200).nullable().optional(),
});

export const ownershipProofTypeSchema = z.object({ docType: z.enum(OWNERSHIP_PROOF_TYPES) });

export const moderationQuerySchema = z.object({
  status: z.enum(LISTING_STATUSES).default("pending"),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20),
});
export type ModerationQuery = z.infer<typeof moderationQuerySchema>;

/** Période des statistiques de modération, en jours (tableau de bord du back-office). */
export const MODERATION_STATS_PERIODS = [7, 14, 30] as const;
export const moderationStatsQuerySchema = z.object({
  days: z.coerce.number().int().refine((value) => (MODERATION_STATS_PERIODS as readonly number[]).includes(value), {
    message: "Période attendue : 7, 14 ou 30 jours.",
  }).default(14),
});
export type ModerationStatsQuery = z.infer<typeof moderationStatsQuerySchema>;

/** Rectangle visible de la carte : « ouest,sud,est,nord » en degrés (WGS 84). */
export const bboxSchema = z
  .string()
  .trim()
  .transform((value, ctx) => {
    const parts = value.split(",").map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) {
      ctx.addIssue({ code: "custom", message: "Format attendu : ouest,sud,est,nord." });
      return z.NEVER;
    }
    const [west, south, east, north] = parts as [number, number, number, number];
    if (west >= east || south >= north || Math.abs(south) > 90 || Math.abs(north) > 90) {
      ctx.addIssue({ code: "custom", message: "Rectangle de carte invalide." });
      return z.NEVER;
    }
    return { west, south, east, north };
  });
export type Bbox = z.output<typeof bboxSchema>;

/** Liste « a,b,c » dans l'URL. */
const csv = (max: number) =>
  z
    .string()
    .trim()
    .transform((value) =>
      value
        .split(",")
        .map((part) => part.trim())
        .filter(Boolean),
    )
    .pipe(z.array(z.string().max(40)).max(max));

const booleanParam = z.enum(["true", "false", "1", "0"]).transform((v) => v === "true" || v === "1");

/** Filtres de la carte (sans pagination ni tri), partagés par la recherche et la vue carte. */
export const listingFiltersSchema = z.object({
  transaction: z.enum(TRANSACTION_TYPES).optional(),
  /** Identifiant, slug ou nom d'une zone (« Fidjrossè », « Haie Vive ») : ses sous-zones sont incluses. */
  zone: z.string().trim().max(120).optional(),
  type: csv(20).optional(),
  category: z.enum(PROPERTY_CATEGORIES).optional(),
  minPrice: priceXofSchema.optional(),
  maxPrice: priceXofSchema.optional(),
  minSurface: z.coerce.number().positive().optional(),
  maxSurface: z.coerce.number().positive().optional(),
  minBedrooms: z.coerce.number().int().min(0).max(50).optional(),
  minBathrooms: z.coerce.number().int().min(0).max(50).optional(),
  amenities: csv(20).optional(),
  condition: z.enum(PROPERTY_CONDITIONS).optional(),
  furnished: booleanParam.optional(),
  maxAdvanceMonths: z.coerce.number().int().min(0).max(36).optional(),
  maxDepositMonths: z.coerce.number().int().min(0).max(36).optional(),
  noAgencyFee: booleanParam.optional(),
  /** Publiée (ou reconfirmée) depuis au plus N jours. */
  publishedWithinDays: z.coerce.number().int().min(1).max(365).optional(),
  /** Vendeurs dont l'identité est vérifiée (niveau 1 ou plus, M13). */
  verified: booleanParam.optional(),
  bbox: bboxSchema.optional(),
  /** « Autour de moi » : centre et rayon en kilomètres. */
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  radiusKm: z.coerce.number().positive().max(100).optional(),
});

export const LISTING_SORTS = ["relevance", "recent", "price_asc", "price_desc", "distance"] as const;

const priceRange = (v: { minPrice?: number; maxPrice?: number }) =>
  v.minPrice === undefined || v.maxPrice === undefined || v.minPrice <= v.maxPrice;
const surfaceRange = (v: { minSurface?: number; maxSurface?: number }) =>
  v.minSurface === undefined || v.maxSurface === undefined || v.minSurface <= v.maxSurface;
const nearComplete = (v: { lat?: number; lng?: number }) => (v.lat === undefined) === (v.lng === undefined);

export const listingQuerySchema = listingFiltersSchema
  .extend({
    sort: z.enum(LISTING_SORTS).default("relevance"),
    page: z.coerce.number().int().min(1).max(500).default(1),
    pageSize: z.coerce.number().int().min(1).max(50).default(20),
  })
  .refine(priceRange, { message: "Le prix minimum doit être inférieur ou égal au prix maximum.", path: ["minPrice"] })
  .refine(surfaceRange, { message: "La surface minimale doit être inférieure ou égale à la maximale.", path: ["minSurface"] })
  .refine(nearComplete, { message: "Indiquez à la fois la latitude et la longitude.", path: ["lat"] })
  .refine((v) => v.sort !== "distance" || v.lat !== undefined, {
    message: "Le tri par proximité demande une position (lat, lng).",
    path: ["sort"],
  });
export type ListingQuery = z.output<typeof listingQuerySchema>;

export const listingMapQuerySchema = listingFiltersSchema
  .extend({ limit: z.coerce.number().int().min(1).max(2000).default(500) })
  .refine(priceRange, { message: "Le prix minimum doit être inférieur ou égal au prix maximum.", path: ["minPrice"] })
  .refine(nearComplete, { message: "Indiquez à la fois la latitude et la longitude.", path: ["lat"] });
export type ListingMapQuery = z.output<typeof listingMapQuerySchema>;
