import type { Locale, TransactionType } from "@immobile/shared";

/** Types de biens proposés dans le formulaire de la maquette (clés du référentiel). */
export const SEARCHABLE_PROPERTY_TYPES = ["apartment", "house", "villa", "land", "studio"] as const;
export type PropertyTypeCode = (typeof SEARCHABLE_PROPERTY_TYPES)[number];

/** Bien : objet physique durable (D-02). */
export interface DemoProperty {
  typeCode: PropertyTypeCode;
  zone: string;
  district: string;
  surfaceM2: number;
  bedrooms: number;
  bathrooms: number;
  /** Illustration CSS utilisée tant qu'il n'y a pas de vraies photos. */
  scene: string;
}

/** Annonce : offre datée portant sur un bien (D-02). */
export interface DemoListing {
  slug: string;
  transaction: TransactionType;
  title: Record<Locale, string>;
  priceXof: number;
  sellerVerified: boolean;
  property: DemoProperty;
}

/** Données fictives de démonstration : aucune annonce réelle. */
export const demoListings: DemoListing[] = [
  {
    slug: "appartement-fidjrosse-cotonou-demo",
    transaction: "rent",
    title: { fr: "Appartement lumineux près de la plage", en: "Bright apartment near the beach" },
    priceXof: 180000,
    sellerVerified: true,
    property: {
      typeCode: "apartment",
      zone: "Cotonou",
      district: "Fidjrossè",
      surfaceM2: 82,
      bedrooms: 2,
      bathrooms: 2,
      scene: "scene-coast",
    },
  },
  {
    slug: "maison-godomey-calavi-demo",
    transaction: "sale",
    title: { fr: "Maison familiale avec cour", en: "Family home with a courtyard" },
    priceXof: 45000000,
    sellerVerified: false,
    property: {
      typeCode: "house",
      zone: "Abomey-Calavi",
      district: "Godomey",
      surfaceM2: 145,
      bedrooms: 4,
      bathrooms: 3,
      scene: "scene-courtyard",
    },
  },
  {
    slug: "villa-agla-cotonou-demo",
    transaction: "rent",
    title: { fr: "Villa contemporaine à Agla", en: "Contemporary villa in Agla" },
    priceXof: 350000,
    sellerVerified: true,
    property: {
      typeCode: "villa",
      zone: "Cotonou",
      district: "Agla",
      surfaceM2: 210,
      bedrooms: 4,
      bathrooms: 3,
      scene: "scene-garden",
    },
  },
  {
    slug: "terrain-ouando-porto-novo-demo",
    transaction: "sale",
    title: { fr: "Terrain résidentiel à Ouando", en: "Residential plot in Ouando" },
    priceXof: 22000000,
    sellerVerified: false,
    property: {
      typeCode: "land",
      zone: "Porto-Novo",
      district: "Ouando",
      surfaceM2: 500,
      bedrooms: 0,
      bathrooms: 0,
      scene: "scene-land",
    },
  },
  {
    slug: "studio-akpakpa-cotonou-demo",
    transaction: "rent",
    title: { fr: "Studio meublé à Akpakpa", en: "Furnished studio in Akpakpa" },
    priceXof: 95000,
    sellerVerified: true,
    property: {
      typeCode: "studio",
      zone: "Cotonou",
      district: "Akpakpa",
      surfaceM2: 38,
      bedrooms: 1,
      bathrooms: 1,
      scene: "scene-studio",
    },
  },
  {
    slug: "maison-ekpe-seme-podji-demo",
    transaction: "sale",
    title: { fr: "Maison de plain-pied à Sèmè-Podji", en: "Single-storey home in Sèmè-Podji" },
    priceXof: 28000000,
    sellerVerified: true,
    property: {
      typeCode: "house",
      zone: "Sèmè-Podji",
      district: "Ekpè",
      surfaceM2: 120,
      bedrooms: 3,
      bathrooms: 2,
      scene: "scene-home",
    },
  },
];

export function findDemoListing(slug: string): DemoListing | undefined {
  return demoListings.find((listing) => listing.slug === slug);
}
