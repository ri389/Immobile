import type { PropertyCategory, RoleCode, ZoneLevel } from "@immobile/shared";

export const ROLES: { id: number; code: RoleCode }[] = [
  { id: 1, code: "client" },
  { id: 2, code: "seller" },
  { id: 3, code: "moderator" },
  { id: 4, code: "verifier" },
  { id: 5, code: "support" },
  { id: 6, code: "admin" },
  { id: 7, code: "superadmin" },
];

/** Types de biens de la section 7.3 (M3). */
export const PROPERTY_TYPES: {
  code: string;
  category: PropertyCategory;
  labelFr: string;
  labelEn: string;
}[] = [
  { code: "house", category: "residential", labelFr: "Maison", labelEn: "House" },
  { code: "villa", category: "residential", labelFr: "Villa", labelEn: "Villa" },
  { code: "apartment", category: "residential", labelFr: "Appartement", labelEn: "Apartment" },
  { code: "studio", category: "residential", labelFr: "Studio", labelEn: "Studio" },
  { code: "room", category: "residential", labelFr: "Chambre", labelEn: "Room" },
  { code: "duplex", category: "residential", labelFr: "Duplex", labelEn: "Duplex" },
  { code: "shop", category: "commercial", labelFr: "Boutique", labelEn: "Shop" },
  { code: "store", category: "commercial", labelFr: "Magasin", labelEn: "Store" },
  { code: "warehouse", category: "commercial", labelFr: "Entrepôt", labelEn: "Warehouse" },
  { code: "commercial_premises", category: "commercial", labelFr: "Local commercial", labelEn: "Commercial premises" },
  { code: "restaurant", category: "commercial", labelFr: "Restaurant", labelEn: "Restaurant" },
  { code: "office", category: "office", labelFr: "Bureau", labelEn: "Office" },
  { code: "open_space", category: "office", labelFr: "Plateau", labelEn: "Open-plan floor" },
  { code: "coworking", category: "office", labelFr: "Espace partagé", labelEn: "Shared workspace" },
  { code: "land", category: "land", labelFr: "Terrain", labelEn: "Land" },
];

/** Équipements de la section 7.3 (M3). */
export const AMENITIES: { code: string; labelFr: string; labelEn: string }[] = [
  { code: "water_soneb", labelFr: "Eau (SONEB)", labelEn: "Mains water (SONEB)" },
  { code: "electricity_sbee", labelFr: "Électricité (SBEE)", labelEn: "Mains electricity (SBEE)" },
  { code: "borehole", labelFr: "Forage", labelEn: "Borehole" },
  { code: "generator", labelFr: "Groupe électrogène", labelEn: "Generator" },
  { code: "solar_panels", labelFr: "Panneaux solaires", labelEn: "Solar panels" },
  { code: "air_conditioning", labelFr: "Climatisation", labelEn: "Air conditioning" },
  { code: "fence", labelFr: "Clôture", labelEn: "Fence" },
  { code: "guard", labelFr: "Gardien", labelEn: "Guard" },
  { code: "parking", labelFr: "Parking", labelEn: "Parking" },
  { code: "fiber_internet", labelFr: "Internet fibre", labelEn: "Fibre internet" },
  { code: "equipped_kitchen", labelFr: "Cuisine équipée", labelEn: "Equipped kitchen" },
];

export interface SeedZone {
  slug: string;
  nameFr: string;
  nameEn?: string;
  level: ZoneLevel;
  /** Centre approximatif, à remplacer par une source officielle ou OSM [À VÉRIFIER]. */
  centroid?: { lat: number; lng: number };
  children?: SeedZone[];
}

const n = (slug: string, nameFr: string): SeedZone => ({ slug, nameFr, level: "neighborhood" });
const d = (slug: string, nameFr: string): SeedZone => ({ slug, nameFr, level: "district" });

/**
 * Référentiel de départ limité aux zones de lancement (H-02).
 * Liste partielle : la hiérarchie complète (arrondissements, quartiers) et les
 * contours doivent être importés depuis une source officielle ou OpenStreetMap
 * (section 7.7, [À VÉRIFIER : source et licence]).
 */
export const ZONES: SeedZone[] = [
  {
    slug: "littoral",
    nameFr: "Littoral",
    level: "department",
    children: [
      {
        slug: "cotonou",
        nameFr: "Cotonou",
        level: "commune",
        centroid: { lat: 6.3654, lng: 2.4183 },
        children: [
          n("fidjrosse", "Fidjrossè"),
          n("agla", "Agla"),
          n("akpakpa", "Akpakpa"),
          n("cadjehoun", "Cadjèhoun"),
          n("gbegamey", "Gbégamey"),
          n("haie-vive", "Haie Vive"),
          n("zogbo", "Zogbo"),
          n("ganhi", "Ganhi"),
          n("vedoko", "Vèdoko"),
        ],
      },
    ],
  },
  {
    slug: "atlantique",
    nameFr: "Atlantique",
    nameEn: "Atlantic",
    level: "department",
    children: [
      {
        slug: "abomey-calavi",
        nameFr: "Abomey-Calavi",
        level: "commune",
        centroid: { lat: 6.4485, lng: 2.3557 },
        children: [d("godomey", "Godomey"), d("akassato", "Akassato"), d("togba", "Togba")],
      },
    ],
  },
  {
    slug: "oueme",
    nameFr: "Ouémé",
    level: "department",
    children: [
      {
        slug: "porto-novo",
        nameFr: "Porto-Novo",
        level: "commune",
        centroid: { lat: 6.4969, lng: 2.6289 },
        children: [n("ouando", "Ouando"), n("tokpota", "Tokpota")],
      },
      {
        slug: "seme-podji",
        nameFr: "Sèmè-Podji",
        level: "commune",
        centroid: { lat: 6.38, lng: 2.6 },
        children: [d("ekpe", "Ekpè"), d("agblangandan", "Agblangandan"), d("djeregbe", "Djèrègbé")],
      },
    ],
  },
  {
    slug: "borgou",
    nameFr: "Borgou",
    level: "department",
    children: [
      {
        slug: "parakou",
        nameFr: "Parakou",
        level: "commune",
        centroid: { lat: 9.3372, lng: 2.6303 },
        children: [n("banikanni", "Banikanni"), n("albarika", "Albarika"), n("titirou", "Titirou")],
      },
    ],
  },
];
