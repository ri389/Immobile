import { listingSearchSchema, type ListingSearch } from "@immobile/shared";
import type { DemoListing } from "./demo-listings";

type SearchParams = Record<string, string | string[] | undefined>;

export type ParsedSearch =
  | { ok: true; criteria: ListingSearch }
  | { ok: false; criteria: ListingSearch; errors: string[] };

/** Lit les critères de l'URL avec le schéma partagé avec l'API (RG-REC-03). */
export function parseSearchParams(params: SearchParams): ParsedSearch {
  const flat = Object.fromEntries(
    Object.entries(params)
      .map(([key, value]) => [key, Array.isArray(value) ? value[0] : value])
      .filter(([, value]) => value !== undefined && value !== ""),
  );
  const result = listingSearchSchema.safeParse(flat);
  if (result.success) return { ok: true, criteria: result.data };
  return {
    ok: false,
    criteria: listingSearchSchema.parse({}),
    errors: result.error.issues.map((issue) => issue.message),
  };
}

function normalize(text: string) {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("fr");
}

/** Filtre les annonces fictives ; sera remplacé par l'appel à l'API de recherche. */
export function filterDemoListings(listings: DemoListing[], criteria: ListingSearch): DemoListing[] {
  const zone = criteria.zone ? normalize(criteria.zone) : "";
  return listings.filter((listing) => {
    const { property } = listing;
    if (criteria.transaction && listing.transaction !== criteria.transaction) return false;
    if (zone && !normalize(`${property.zone} ${property.district}`).includes(zone)) return false;
    if (criteria.type && property.typeCode !== criteria.type) return false;
    if (criteria.minPrice !== undefined && listing.priceXof < criteria.minPrice) return false;
    if (criteria.maxPrice !== undefined && listing.priceXof > criteria.maxPrice) return false;
    if (criteria.minBedrooms !== undefined && property.bedrooms < criteria.minBedrooms) return false;
    return true;
  });
}
