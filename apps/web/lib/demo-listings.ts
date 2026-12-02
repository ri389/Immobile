import type { Locale, TransactionType } from "@immobile/shared";

/** Types de biens proposés dans les filtres (clés du référentiel). */
export const SEARCHABLE_PROPERTY_TYPES = ["apartment", "house", "villa", "duplex", "studio", "land"] as const;
export type PropertyTypeCode = (typeof SEARCHABLE_PROPERTY_TYPES)[number];

/** Équipements affichés sur la fiche (clés traduites dans « Amenities »). */
export const AMENITY_CODES = [
  "kitchen",
  "garden",
  "water",
  "aircon",
  "parking",
  "guard",
  "furnished",
  "pool",
  "seaView",
  "balcony",
  "fenced",
  "electricity",
] as const;
export type AmenityCode = (typeof AMENITY_CODES)[number];

/** Photos libres de droits (Unsplash) servies depuis /public/photos. */
export const PHOTOS = {
  villaGarden: "/photos/villa-jardin.jpg",
  poolSea: "/photos/piscine-mer.jpg",
  terrace: "/photos/terrasse-cocotiers.jpg",
  poolPalms: "/photos/piscine-palmiers.jpg",
  livingRoom: "/photos/salon.jpg",
  lounge: "/photos/sejour.jpg",
  balconyHouse: "/photos/maison-balcon.jpg",
  street: "/photos/rue-maisons.jpg",
  gardenHouse: "/photos/maison-jardin.jpg",
  aerial: "/photos/vue-aerienne.jpg",
  portoNovo: "/photos/porto-novo.jpg",
} as const;
export type PhotoKey = keyof typeof PHOTOS;

/** Bien : objet physique durable (D-02). */
export interface DemoProperty {
  typeCode: PropertyTypeCode;
  zone: string;
  district: string;
  /** Repère approximatif : l'adresse exacte n'est jamais publiée (M5). */
  landmark: Record<Locale, string>;
  surfaceM2: number;
  bedrooms: number;
  bathrooms: number;
  amenities: AmenityCode[];
  /** Photo principale puis galerie. */
  photos: PhotoKey[];
  /** Position approximative sur la carte stylisée, en pourcentage. */
  mapPosition: { x: number; y: number };
}

/** Annonce : offre datée portant sur un bien (D-02). */
export interface DemoListing {
  slug: string;
  transaction: TransactionType;
  title: Record<Locale, string>;
  description: Record<Locale, string>;
  priceXof: number;
  sellerVerified: boolean;
  /** Nom d'affichage fictif du vendeur (coordonnées masquées jusqu'à la visite acceptée). */
  sellerName: string;
  tag?: "new" | "furnished" | "available" | "seaView";
  featured?: boolean;
  property: DemoProperty;
}

/** Données fictives de démonstration : aucune annonce réelle. */
export const demoListings: DemoListing[] = [
  {
    slug: "villa-agla-cotonou-demo",
    transaction: "rent",
    title: { fr: "Villa contemporaine à Agla", en: "Contemporary villa in Agla" },
    description: {
      fr: "Villa sur deux niveaux dans un quartier calme, à quelques minutes des grands axes. Séjour traversant ouvert sur le jardin, cuisine équipée, quatre chambres dont une suite parentale. Gardiennage partagé, forage et réserve d’eau, place pour deux véhicules.",
      en: "Two-storey villa in a quiet neighbourhood, a few minutes from the main roads. Through living room opening onto the garden, fitted kitchen, four bedrooms including a master suite. Shared security, borehole and water tank, parking for two cars.",
    },
    priceXof: 350000,
    sellerVerified: true,
    sellerName: "Afi K.",
    tag: "furnished",
    featured: true,
    property: {
      typeCode: "villa",
      zone: "Cotonou",
      district: "Agla",
      landmark: { fr: "près du carrefour Agla Hlazounto", en: "near the Agla Hlazounto junction" },
      surfaceM2: 210,
      bedrooms: 4,
      bathrooms: 3,
      amenities: ["kitchen", "garden", "water", "aircon", "parking", "guard"],
      photos: ["villaGarden", "lounge", "livingRoom", "terrace", "poolPalms"],
      mapPosition: { x: 52, y: 30 },
    },
  },
  {
    slug: "appartement-fidjrosse-cotonou-demo",
    transaction: "rent",
    title: { fr: "Appartement lumineux près de la plage", en: "Bright apartment near the beach" },
    description: {
      fr: "Appartement traversant au deuxième étage, à deux rues de la plage de Fidjrossè. Grand séjour, deux chambres avec placards, deux salles d’eau et un balcon qui capte la brise de mer.",
      en: "Dual-aspect second-floor apartment, two streets from Fidjrossè beach. Large living room, two bedrooms with wardrobes, two shower rooms and a balcony that catches the sea breeze.",
    },
    priceXof: 180000,
    sellerVerified: true,
    sellerName: "Rodrigue A.",
    tag: "new",
    property: {
      typeCode: "apartment",
      zone: "Cotonou",
      district: "Fidjrossè",
      landmark: { fr: "à deux rues de la plage", en: "two streets from the beach" },
      surfaceM2: 82,
      bedrooms: 2,
      bathrooms: 2,
      amenities: ["kitchen", "balcony", "aircon", "water", "electricity"],
      photos: ["poolSea", "livingRoom", "lounge", "terrace", "poolPalms"],
      mapPosition: { x: 18, y: 20 },
    },
  },
  {
    slug: "studio-akpakpa-cotonou-demo",
    transaction: "rent",
    title: { fr: "Studio meublé à Akpakpa", en: "Furnished studio in Akpakpa" },
    description: {
      fr: "Studio entièrement meublé dans une résidence sécurisée, idéal pour une première installation. Coin cuisine équipé, salle d’eau, climatisation et compteur électrique individuel.",
      en: "Fully furnished studio in a secure residence, ideal for a first home. Fitted kitchenette, shower room, air conditioning and an individual electricity meter.",
    },
    priceXof: 95000,
    sellerVerified: true,
    sellerName: "Mireille D.",
    tag: "furnished",
    property: {
      typeCode: "studio",
      zone: "Cotonou",
      district: "Akpakpa",
      landmark: { fr: "à proximité du marché Gbogbanou", en: "close to Gbogbanou market" },
      surfaceM2: 38,
      bedrooms: 1,
      bathrooms: 1,
      amenities: ["furnished", "kitchen", "aircon", "electricity", "guard"],
      photos: ["livingRoom", "lounge", "street", "terrace", "poolPalms"],
      mapPosition: { x: 30, y: 46 },
    },
  },
  {
    slug: "maison-cadjehoun-cotonou-demo",
    transaction: "rent",
    title: { fr: "Maison avec jardin à Cadjèhoun", en: "House with a garden in Cadjèhoun" },
    description: {
      fr: "Maison de plain-pied entourée d’un jardin clôturé. Trois chambres, deux salles d’eau, cuisine séparée et cour pour stationner un véhicule.",
      en: "Single-storey house surrounded by a fenced garden. Three bedrooms, two shower rooms, separate kitchen and a yard to park a car.",
    },
    priceXof: 220000,
    sellerVerified: false,
    sellerName: "Gildas H.",
    tag: "available",
    property: {
      typeCode: "house",
      zone: "Cotonou",
      district: "Cadjèhoun",
      landmark: { fr: "non loin de l’aéroport", en: "not far from the airport" },
      surfaceM2: 120,
      bedrooms: 3,
      bathrooms: 2,
      amenities: ["garden", "fenced", "parking", "kitchen"],
      photos: ["balconyHouse", "lounge", "livingRoom", "gardenHouse", "terrace"],
      mapPosition: { x: 62, y: 58 },
    },
  },
  {
    slug: "appartement-gbegamey-cotonou-demo",
    transaction: "rent",
    title: { fr: "Appartement en rez-de-cour", en: "Ground-floor apartment with a yard" },
    description: {
      fr: "Appartement de deux chambres au rez-de-chaussée d’une petite maison de ville, avec accès direct à la cour. Proche des écoles et des commerces.",
      en: "Two-bedroom apartment on the ground floor of a small townhouse, with direct access to the yard. Close to schools and shops.",
    },
    priceXof: 140000,
    sellerVerified: false,
    sellerName: "Josiane T.",
    tag: "available",
    property: {
      typeCode: "apartment",
      zone: "Cotonou",
      district: "Gbégamey",
      landmark: { fr: "près du stade de l’Amitié", en: "near the Friendship Stadium" },
      surfaceM2: 70,
      bedrooms: 2,
      bathrooms: 1,
      amenities: ["kitchen", "water", "fenced"],
      photos: ["street", "livingRoom", "lounge", "terrace", "gardenHouse"],
      mapPosition: { x: 22, y: 66 },
    },
  },
  {
    slug: "duplex-fidjrosse-cotonou-demo",
    transaction: "rent",
    title: { fr: "Duplex face à l’océan", en: "Ocean-front duplex" },
    description: {
      fr: "Duplex de standing avec vue dégagée sur l’océan. Trois suites, grande terrasse, piscine partagée et accès sécurisé.",
      en: "High-end duplex with an open view of the ocean. Three en-suite bedrooms, large terrace, shared pool and secure access.",
    },
    priceXof: 300000,
    sellerVerified: true,
    sellerName: "Serge M.",
    tag: "seaView",
    property: {
      typeCode: "duplex",
      zone: "Cotonou",
      district: "Fidjrossè",
      landmark: { fr: "route des pêches", en: "along the Route des Pêches" },
      surfaceM2: 160,
      bedrooms: 3,
      bathrooms: 3,
      amenities: ["seaView", "pool", "aircon", "guard", "parking", "balcony"],
      photos: ["poolPalms", "lounge", "livingRoom", "terrace", "poolSea"],
      mapPosition: { x: 40, y: 76 },
    },
  },
  {
    slug: "villa-cocotiers-fidjrosse-demo",
    transaction: "sale",
    title: { fr: "Villa des Cocotiers", en: "Palm Grove Villa" },
    description: {
      fr: "Villa d’architecte avec piscine à débordement, à quelques pas de la mer. Cinq chambres, vastes pièces de vie ouvertes sur la terrasse et le jardin tropical.",
      en: "Architect-designed villa with an infinity pool, a short walk from the sea. Five bedrooms and large living spaces opening onto the terrace and tropical garden.",
    },
    priceXof: 185000000,
    sellerVerified: true,
    sellerName: "Clarisse B.",
    tag: "seaView",
    featured: true,
    property: {
      typeCode: "villa",
      zone: "Cotonou",
      district: "Fidjrossè",
      landmark: { fr: "quartier résidentiel bord de mer", en: "seaside residential area" },
      surfaceM2: 320,
      bedrooms: 5,
      bathrooms: 4,
      amenities: ["pool", "seaView", "garden", "aircon", "parking", "guard"],
      photos: ["poolSea", "lounge", "livingRoom", "terrace", "poolPalms"],
      mapPosition: { x: 14, y: 34 },
    },
  },
  {
    slug: "maison-lagune-ouando-porto-novo-demo",
    transaction: "sale",
    title: { fr: "Maison de la Lagune", en: "Lagoon House" },
    description: {
      fr: "Maison familiale sur une parcelle arborée, proche de la lagune. Quatre chambres, terrasse couverte et dépendance pour le personnel.",
      en: "Family home on a wooded plot near the lagoon. Four bedrooms, covered terrace and an annex for staff.",
    },
    priceXof: 120000000,
    sellerVerified: true,
    sellerName: "Hervé G.",
    featured: true,
    property: {
      typeCode: "house",
      zone: "Porto-Novo",
      district: "Ouando",
      landmark: { fr: "à proximité de la lagune", en: "close to the lagoon" },
      surfaceM2: 260,
      bedrooms: 4,
      bathrooms: 3,
      amenities: ["garden", "balcony", "parking", "water", "fenced"],
      photos: ["terrace", "lounge", "livingRoom", "gardenHouse", "poolPalms"],
      mapPosition: { x: 78, y: 22 },
    },
  },
  {
    slug: "maison-godomey-calavi-demo",
    transaction: "sale",
    title: { fr: "Maison familiale avec cour", en: "Family home with a courtyard" },
    description: {
      fr: "Maison familiale avec grande cour intérieure, dans un quartier en plein essor. Quatre chambres et trois salles d’eau.",
      en: "Family home with a large inner courtyard, in a fast-growing neighbourhood. Four bedrooms and three shower rooms.",
    },
    priceXof: 45000000,
    sellerVerified: false,
    sellerName: "Bernadin S.",
    property: {
      typeCode: "house",
      zone: "Abomey-Calavi",
      district: "Godomey",
      landmark: { fr: "près de l’échangeur de Godomey", en: "near the Godomey interchange" },
      surfaceM2: 145,
      bedrooms: 4,
      bathrooms: 3,
      amenities: ["fenced", "parking", "water", "kitchen"],
      photos: ["gardenHouse", "lounge", "livingRoom", "street", "terrace"],
      mapPosition: { x: 70, y: 40 },
    },
  },
  {
    slug: "maison-ekpe-seme-podji-demo",
    transaction: "sale",
    title: { fr: "Maison de plain-pied à Sèmè-Podji", en: "Single-storey home in Sèmè-Podji" },
    description: {
      fr: "Maison de plain-pied récente, sur une parcelle clôturée. Trois chambres, séjour lumineux et jardin à aménager.",
      en: "Recent single-storey home on a fenced plot. Three bedrooms, bright living room and a garden ready to landscape.",
    },
    priceXof: 28000000,
    sellerVerified: true,
    sellerName: "Nadège Z.",
    property: {
      typeCode: "house",
      zone: "Sèmè-Podji",
      district: "Ekpè",
      landmark: { fr: "à cinq minutes de la route inter-États", en: "five minutes from the inter-state road" },
      surfaceM2: 120,
      bedrooms: 3,
      bathrooms: 2,
      amenities: ["fenced", "garden", "electricity", "water"],
      photos: ["balconyHouse", "livingRoom", "lounge", "gardenHouse", "terrace"],
      mapPosition: { x: 86, y: 52 },
    },
  },
  {
    slug: "terrain-ouando-porto-novo-demo",
    transaction: "sale",
    title: { fr: "Terrain résidentiel à Ouando", en: "Residential plot in Ouando" },
    description: {
      fr: "Parcelle de 500 m² dans une zone résidentielle viabilisée, avec accès par une voie praticable toute l’année.",
      en: "500 m² plot in a serviced residential area, reached by a road usable all year round.",
    },
    priceXof: 22000000,
    sellerVerified: false,
    sellerName: "Théodore K.",
    property: {
      typeCode: "land",
      zone: "Porto-Novo",
      district: "Ouando",
      landmark: { fr: "zone résidentielle viabilisée", en: "serviced residential area" },
      surfaceM2: 500,
      bedrooms: 0,
      bathrooms: 0,
      amenities: ["electricity", "water"],
      photos: ["aerial", "portoNovo", "street", "gardenHouse", "terrace"],
      mapPosition: { x: 82, y: 70 },
    },
  },
];

export function findDemoListing(slug: string): DemoListing | undefined {
  return demoListings.find((listing) => listing.slug === slug);
}

export function photoUrl(key: PhotoKey): string {
  return PHOTOS[key];
}

/** Initiales affichées dans la pastille du vendeur. */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .replace(/[^\p{L}]/gu, "")
    .slice(0, 2)
    .toUpperCase();
}
