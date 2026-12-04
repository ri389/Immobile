import { listingQuerySchema, type ListingQuery } from "@immobile/shared";

export type SearchParams = Record<string, string | string[] | undefined>;

/** Paramètres de l'URL transmis à l'API de recherche (RG-REC-03 : l'URL reflète les filtres). */
export const SEARCH_KEYS = [
  "transaction",
  "zone",
  "type",
  "category",
  "minPrice",
  "maxPrice",
  "minSurface",
  "maxSurface",
  "minBedrooms",
  "minBathrooms",
  "amenities",
  "condition",
  "furnished",
  "maxAdvanceMonths",
  "maxDepositMonths",
  "noAgencyFee",
  "publishedWithinDays",
  "verified",
  "bbox",
  "lat",
  "lng",
  "radiusKm",
  "sort",
  "page",
  "pageSize",
] as const;

export type ParsedSearch = {
  /** Critères bruts de l'URL, retenus parmi les clés connues (chaînes, prêts pour l'API). */
  query: Record<string, string>;
  criteria: ListingQuery;
} & ({ ok: true } | { ok: false; errors: string[] });

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Lit les critères de l'URL avec le schéma partagé avec l'API. */
export function parseSearchParams(params: SearchParams): ParsedSearch {
  const query: Record<string, string> = {};
  for (const key of SEARCH_KEYS) {
    const value = first(params[key])?.trim();
    if (value) query[key] = value;
  }
  const result = listingQuerySchema.safeParse(query);
  if (result.success) return { ok: true, query, criteria: result.data };
  // Critères incohérents : on cherche sans eux et on explique pourquoi.
  return {
    ok: false,
    query: {},
    criteria: listingQuerySchema.parse({}),
    errors: result.error.issues.map((issue) => issue.message),
  };
}

/** Recopie les critères dans une query string, sans les valeurs par défaut ; revient à la page 1. */
export function toQuery(params: SearchParams, overrides: Record<string, string | undefined> = {}) {
  const query: Record<string, string> = {};
  for (const [key, value] of Object.entries(params)) {
    const v = first(value);
    if (v) query[key] = v;
  }
  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined || value === "") delete query[key];
    else query[key] = value;
  }
  if (!("page" in overrides)) delete query.page;
  return query;
}
