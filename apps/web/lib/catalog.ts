import type { ListingCard, ListingDetail, ListingSearchResult, Locale, ZoneRef } from "@immobile/shared";
import { API_URL } from "./api";

/**
 * Lectures de l'API des annonces depuis le serveur Next.js (pages rendues côté serveur,
 * indexables : M4). Les listes de référence sont mises en cache une heure.
 */

export type ApiRead<T> = { ok: true; data: T } | { ok: false; status: number; body?: Record<string, unknown> };

async function apiGet<T>(path: string, revalidate?: number): Promise<ApiRead<T>> {
  try {
    const response = await fetch(`${API_URL}${path}`, {
      headers: { accept: "application/json" },
      ...(revalidate ? { next: { revalidate } } : { cache: "no-store" as const }),
    });
    const body = (await response.json().catch(() => ({}))) as unknown;
    if (response.ok) return { ok: true, data: body as T };
    return { ok: false, status: response.status, body: body as Record<string, unknown> };
  } catch {
    return { ok: false, status: 0 };
  }
}

export interface Reference {
  /** Libellé d'un type de bien dans la langue de la page. */
  typeLabel: (code: string) => string;
  amenityLabel: (code: string) => string;
  types: { code: string; category: string; label: string }[];
}

interface Labeled {
  code: string;
  labelFr: string;
  labelEn: string;
}

/** Types de biens et équipements, libellés en français et en anglais par l'API. */
export async function getReference(locale: Locale): Promise<Reference> {
  const [types, amenities] = await Promise.all([
    apiGet<(Labeled & { category: string })[]>("/property-types", 3600),
    apiGet<Labeled[]>("/amenities", 3600),
  ]);
  const label = (item: Labeled) => (locale === "en" ? item.labelEn : item.labelFr);
  const typeMap = new Map((types.ok ? types.data : []).map((item) => [item.code, label(item)]));
  const amenityMap = new Map((amenities.ok ? amenities.data : []).map((item) => [item.code, label(item)]));
  return {
    typeLabel: (code) => typeMap.get(code) ?? code,
    amenityLabel: (code) => amenityMap.get(code) ?? code,
    types: (types.ok ? types.data : []).map((item) => ({ code: item.code, category: item.category, label: label(item) })),
  };
}

export function searchListings(query: Record<string, string>) {
  return apiGet<ListingSearchResult>(`/listings?${new URLSearchParams(query)}`);
}

export function getListing(slug: string) {
  return apiGet<ListingDetail>(`/listings/${encodeURIComponent(slug)}`);
}

/** « La sélection » de l'accueil : annonces récentes de vendeurs vérifiés. */
export async function featuredListings(): Promise<ListingCard[]> {
  const result = await apiGet<ListingSearchResult>("/listings?verified=1&pageSize=3&sort=relevance", 300);
  return result.ok ? result.data.items : [];
}

/** Nom d'une zone dans la langue de la page. */
export function zoneName(zone: ZoneRef, locale: Locale) {
  return locale === "en" ? zone.nameEn : zone.nameFr;
}

/** « Fidjrossè, Cotonou » : quartier (ou arrondissement) puis commune. */
export function placeLabel(path: ZoneRef[], locale: Locale) {
  const precise = path.at(-1);
  const commune = path.find((zone) => zone.level === "commune");
  if (!precise) return "";
  if (!commune || commune.id === precise.id) return zoneName(precise, locale);
  return `${zoneName(precise, locale)}, ${zoneName(commune, locale)}`;
}
