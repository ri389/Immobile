import {
  LISTING_DESCRIPTION_MIN,
  LISTING_TITLE_MAX,
  LISTING_TITLE_MIN,
  type ListingStatus,
} from "@immobile/shared";
import type { GeoPoint } from "../database/schema/columns";
import type { ListingRow } from "./listing-read.service";

/** Champs obligatoires à la soumission (section 7.5) ; renvoie les champs manquants. */
export function missingFields(row: ListingRow, photoCount: number, minPhotos: number): string[] {
  const missing: string[] = [];
  if (!row.zoneId) missing.push("zoneId");
  if (!row.location) missing.push("location");
  if (!row.landmark?.trim()) missing.push("landmark");
  if (!row.priceXof) missing.push("priceXof");
  const isLand = row.category === "land";
  if (isLand ? !row.landSurfaceM2 && !row.surfaceM2 : !row.surfaceM2) missing.push(isLand ? "landSurfaceM2" : "surfaceM2");
  const title = row.title.trim().length;
  if (title < LISTING_TITLE_MIN || title > LISTING_TITLE_MAX) missing.push("title");
  if (row.description.trim().length < LISTING_DESCRIPTION_MIN) missing.push("description");
  if (row.transaction === "rent" && !row.rentPeriod) missing.push("rentPeriod");
  if (photoCount < minPhotos) missing.push("photos");
  return missing;
}

/** Actions du vendeur sur le cycle de vie (tableau de la section 7.5). */
export const SELLER_TRANSITIONS = {
  suspend: { from: ["published", "under_offer"], to: "suspended" },
  resume: { from: ["suspended"], to: "published" },
  "under-offer": { from: ["published"], to: "under_offer" },
  available: { from: ["under_offer"], to: "published" },
  close: { from: ["published", "under_offer"], to: "closed" },
  archive: { from: ["published", "suspended", "under_offer", "expired", "closed"], to: "archived" },
  confirm: { from: ["published", "under_offer", "expired"], to: null },
} as const satisfies Record<string, { from: readonly ListingStatus[]; to: ListingStatus | null }>;
export type SellerAction = keyof typeof SELLER_TRANSITIONS;
export const SELLER_ACTIONS = Object.keys(SELLER_TRANSITIONS) as SellerAction[];

/** Statuts où le vendeur peut encore modifier l'annonce (ensuite : republier depuis l'historique). */
export const EDITABLE_STATUSES: readonly string[] = [
  "draft",
  "refused",
  "pending",
  "published",
  "under_offer",
  "suspended",
  "expired",
];
export const PUBLISHED_LIKE: readonly string[] = ["published", "under_offer"];
/** Statuts qui comptent dans le plafond d'annonces actives (RG-ANN-06). */
export const ACTIVE_FOR_CAP = ["pending", "published", "suspended", "under_offer"] as const;

/** Signaux purement informatifs : ils n'empêchent pas la publication automatique. */
export const INFORMATIONAL_FLAGS = new Set(["first_listing"]);
/** Suspension décidée par la modération : le vendeur ne peut pas la lever lui-même. */
export const MODERATION_SUSPENDED_FLAG = "moderation_suspended";

/**
 * Centre du cercle public (RG-CON-02) : la position exacte décalée d'une distance tirée entre
 * 20 % et 80 % du rayon, dans une direction aléatoire. La vraie position reste dans le cercle.
 */
export function blurLocation(exact: GeoPoint, radiusMeters: number, random = Math.random): GeoPoint {
  const distance = radiusMeters * (0.2 + 0.6 * random());
  const angle = 2 * Math.PI * random();
  const dLat = (distance * Math.cos(angle)) / 111_320;
  const dLng = (distance * Math.sin(angle)) / (111_320 * Math.cos((exact.lat * Math.PI) / 180));
  const round = (value: number) => Math.round(value * 1e6) / 1e6;
  return { lat: round(exact.lat + dLat), lng: round(exact.lng + dLng) };
}

/** Distance en mètres entre deux points (haversine). */
export function metersBetween(a: GeoPoint, b: GeoPoint): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 6_371_000 * 2 * Math.asin(Math.sqrt(h));
}

/** RG-ANN-02 : déplacement au-delà duquel la localisation compte comme un changement critique. */
export const CRITICAL_MOVE_METERS = 50;
