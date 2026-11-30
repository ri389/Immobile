import type {
  ListingStatus,
  PropertyCategory,
  TransactionType,
  VerificationLevel,
} from "./constants";

/**
 * Séparation Bien / Annonce (D-02, section 16.2).
 * Le bien décrit l'objet physique durable ; l'annonce décrit une offre datée.
 */
export interface PropertySummary {
  id: string;
  typeCode: string;
  category: PropertyCategory;
  zoneName: string;
  districtName: string | null;
  surfaceM2: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
}

export interface ListingSummary {
  id: string;
  slug: string;
  transaction: TransactionType;
  status: ListingStatus;
  title: string;
  priceXof: number;
  /** Niveau de vérification du vendeur affiché par un badge (M13). */
  sellerVerificationLevel: VerificationLevel;
  publishedAt: string | null;
  property: PropertySummary;
}
