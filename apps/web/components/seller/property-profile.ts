/**
 * Champs de l'étape « Description » selon le type de bien : on ne demande pas des chambres
 * pour un entrepôt ni un étage pour un terrain. L'API exige la surface habitable (ou celle
 * du terrain pour un terrain) : ces profils la gardent toujours.
 */
export type NumberKey = "surfaceM2" | "landSurfaceM2" | "bedrooms" | "bathrooms" | "floor" | "yearBuilt";
type LabelKey =
  | "surfaceLiving"
  | "surfaceUsable"
  | "surfaceSales"
  | "surfaceCovered"
  | "surfaceRoom"
  | "landArea"
  | "plotArea"
  | "bedrooms"
  | "bathrooms"
  | "privateBathroom"
  | "toilets"
  | "floor"
  | "yearBuilt";

export type NumberSpec = { key: NumberKey; label: LabelKey; optional?: boolean };

export type PropertyProfile = {
  numbers: NumberSpec[];
  condition: boolean;
  /** Libellé de la question « meublé », ou null si elle n'a pas de sens. */
  furnished: "furnished" | "furnishedOffice" | "equippedRestaurant" | null;
  /** Équipements proposés ; null = tous. */
  amenities: string[] | null;
};

export const NUMBER_SETTINGS: Record<NumberKey, { min?: number; max?: number; suffix?: "m²" }> = {
  surfaceM2: { min: 1, suffix: "m²" },
  landSurfaceM2: { min: 1, suffix: "m²" },
  bedrooms: { max: 50 },
  bathrooms: { max: 50 },
  floor: { min: -5, max: 100 },
  yearBuilt: { min: 1850, max: 2100 },
};

const UTILITIES = ["water_soneb", "electricity_sbee", "borehole", "generator", "solar_panels"];
const BUSINESS = [...UTILITIES, "air_conditioning", "guard", "parking", "fiber_internet"];

const HOUSE: PropertyProfile = {
  numbers: [
    { key: "surfaceM2", label: "surfaceLiving" },
    { key: "landSurfaceM2", label: "plotArea", optional: true },
    { key: "bedrooms", label: "bedrooms" },
    { key: "bathrooms", label: "bathrooms" },
    { key: "yearBuilt", label: "yearBuilt" },
  ],
  condition: true,
  furnished: "furnished",
  amenities: null,
};

const APARTMENT: PropertyProfile = {
  numbers: [
    { key: "surfaceM2", label: "surfaceLiving" },
    { key: "bedrooms", label: "bedrooms" },
    { key: "bathrooms", label: "bathrooms" },
    { key: "floor", label: "floor" },
    { key: "yearBuilt", label: "yearBuilt" },
  ],
  condition: true,
  furnished: "furnished",
  amenities: null,
};

const PROFILES: Record<string, PropertyProfile> = {
  house: HOUSE,
  villa: HOUSE,
  duplex: HOUSE,
  apartment: APARTMENT,
  studio: {
    numbers: [
      { key: "surfaceM2", label: "surfaceLiving" },
      { key: "bathrooms", label: "bathrooms" },
      { key: "floor", label: "floor" },
    ],
    condition: true,
    furnished: "furnished",
    amenities: null,
  },
  room: {
    numbers: [
      { key: "surfaceM2", label: "surfaceRoom" },
      { key: "bathrooms", label: "privateBathroom" },
      { key: "floor", label: "floor" },
    ],
    condition: true,
    furnished: "furnished",
    amenities: null,
  },
  shop: {
    numbers: [
      { key: "surfaceM2", label: "surfaceSales" },
      { key: "floor", label: "floor" },
    ],
    condition: true,
    furnished: null,
    amenities: BUSINESS,
  },
  store: {
    numbers: [
      { key: "surfaceM2", label: "surfaceSales" },
      { key: "bathrooms", label: "toilets" },
      { key: "floor", label: "floor" },
    ],
    condition: true,
    furnished: null,
    amenities: BUSINESS,
  },
  commercial_premises: {
    numbers: [
      { key: "surfaceM2", label: "surfaceUsable" },
      { key: "bathrooms", label: "toilets" },
      { key: "floor", label: "floor" },
      { key: "yearBuilt", label: "yearBuilt" },
    ],
    condition: true,
    furnished: null,
    amenities: BUSINESS,
  },
  restaurant: {
    numbers: [
      { key: "surfaceM2", label: "surfaceUsable" },
      { key: "bathrooms", label: "toilets" },
      { key: "floor", label: "floor" },
    ],
    condition: true,
    furnished: "equippedRestaurant",
    amenities: [...BUSINESS, "equipped_kitchen"],
  },
  warehouse: {
    numbers: [
      { key: "surfaceM2", label: "surfaceCovered" },
      { key: "landSurfaceM2", label: "plotArea", optional: true },
      { key: "yearBuilt", label: "yearBuilt" },
    ],
    condition: true,
    furnished: null,
    amenities: [...UTILITIES, "fence", "guard", "parking"],
  },
  office: {
    numbers: [
      { key: "surfaceM2", label: "surfaceUsable" },
      { key: "bathrooms", label: "toilets" },
      { key: "floor", label: "floor" },
      { key: "yearBuilt", label: "yearBuilt" },
    ],
    condition: true,
    furnished: "furnishedOffice",
    amenities: BUSINESS,
  },
  open_space: {
    numbers: [
      { key: "surfaceM2", label: "surfaceUsable" },
      { key: "bathrooms", label: "toilets" },
      { key: "floor", label: "floor" },
      { key: "yearBuilt", label: "yearBuilt" },
    ],
    condition: true,
    furnished: "furnishedOffice",
    amenities: BUSINESS,
  },
  coworking: {
    numbers: [
      { key: "surfaceM2", label: "surfaceUsable" },
      { key: "floor", label: "floor" },
    ],
    condition: false,
    furnished: null,
    amenities: BUSINESS,
  },
  land: {
    numbers: [{ key: "landSurfaceM2", label: "landArea" }],
    condition: false,
    furnished: null,
    amenities: ["water_soneb", "electricity_sbee", "borehole", "fence"],
  },
};

/** Profil d'un type ; à défaut, celui de sa catégorie (types ajoutés plus tard). */
export function profileOf(typeCode: string | null | undefined, category: string): PropertyProfile {
  if (typeCode && PROFILES[typeCode]) return PROFILES[typeCode];
  if (category === "land") return PROFILES.land!;
  if (category === "commercial") return PROFILES.commercial_premises!;
  if (category === "office") return PROFILES.office!;
  return HOUSE;
}

/** Valeurs à effacer quand le type change : les champs que le nouveau profil ne montre plus. */
export function clearedFor(profile: PropertyProfile, amenities: string[]) {
  const shown = new Set(profile.numbers.map((spec) => spec.key));
  const changes: Partial<Record<NumberKey, null>> & { condition?: null; isFurnished?: null; amenities?: string[] } = {};
  for (const key of Object.keys(NUMBER_SETTINGS) as NumberKey[]) if (!shown.has(key)) changes[key] = null;
  if (!profile.condition) changes.condition = null;
  if (!profile.furnished) changes.isFurnished = null;
  if (profile.amenities) {
    const kept = amenities.filter((code) => profile.amenities!.includes(code));
    if (kept.length !== amenities.length) changes.amenities = kept;
  }
  return changes;
}

export type FactSlot =
  | { kind: "number"; key: NumberKey; label: LabelKey }
  | { kind: "condition" }
  | { kind: "furnished"; label: NonNullable<PropertyProfile["furnished"]> };

/** Caractéristiques à afficher pour un type de bien, dans l'ordre du formulaire (fiche publique, modération). */
export function factSlots(profile: PropertyProfile): FactSlot[] {
  return [
    ...profile.numbers.map((spec) => ({ kind: "number" as const, key: spec.key, label: spec.label })),
    ...(profile.condition ? [{ kind: "condition" as const }] : []),
    ...(profile.furnished ? [{ kind: "furnished" as const, label: profile.furnished }] : []),
  ];
}
