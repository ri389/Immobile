import { listingSearchSchema, type ListingSearch } from "@immobile/shared";
import type { DemoListing } from "./demo-listings";

export type SearchParams = Record<string, string | string[] | undefined>;

export type ParsedSearch =
  | { ok: true; criteria: ListingSearch; verifiedOnly: boolean }
  | { ok: false; criteria: ListingSearch; verifiedOnly: boolean; errors: string[] };

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Lit les critères de l'URL avec le schéma partagé avec l'API (RG-REC-03). */
export function parseSearchParams(params: SearchParams): ParsedSearch {
  const flat = Object.fromEntries(
    Object.entries(params)
      .map(([key, value]) => [key, first(value)])
      .filter(([, value]) => value !== undefined && value !== ""),
  );
  // Filtre « Vendeurs vérifiés » (M13) : propre au site tant que l'API ne l'expose pas.
  const verifiedOnly = first(params.verified) === "1";
  const result = listingSearchSchema.safeParse(flat);
  if (result.success) return { ok: true, criteria: result.data, verifiedOnly };
  return {
    ok: false,
    criteria: listingSearchSchema.parse({}),
    verifiedOnly,
    errors: result.error.issues.map((issue) => issue.message),
  };
}

function normalize(text: string) {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("fr");
}

/** Filtre et trie les annonces fictives ; sera remplacé par l'appel à l'API de recherche. */
export function filterDemoListings(
  listings: DemoListing[],
  criteria: ListingSearch,
  options: { verifiedOnly?: boolean } = {},
): DemoListing[] {
  const zone = criteria.zone ? normalize(criteria.zone) : "";
  const results = listings.filter((listing) => {
    const { property } = listing;
    if (criteria.transaction && listing.transaction !== criteria.transaction) return false;
    if (zone && !normalize(`${property.zone} ${property.district}`).includes(zone)) return false;
    if (criteria.type && property.typeCode !== criteria.type) return false;
    if (criteria.minPrice !== undefined && listing.priceXof < criteria.minPrice) return false;
    if (criteria.maxPrice !== undefined && listing.priceXof > criteria.maxPrice) return false;
    if (criteria.minBedrooms !== undefined && property.bedrooms < criteria.minBedrooms) return false;
    if (options.verifiedOnly && !listing.sellerVerified) return false;
    return true;
  });
  if (criteria.sort === "price_asc") return results.toSorted((a, b) => a.priceXof - b.priceXof);
  if (criteria.sort === "price_desc") return results.toSorted((a, b) => b.priceXof - a.priceXof);
  return results;
}

/** Recopie les critères dans une query string, sans les valeurs par défaut. */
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
  delete query.page;
  return query;
}
