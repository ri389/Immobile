import type {
  ListingStatus,
  PROPERTY_CONDITIONS,
  PropertyCategory,
  SellerType,
  TransactionType,
  VerificationLevel,
} from "./constants";
import type { RentPeriod } from "./schemas/listings";

/**
 * Réponses de l'API des annonces. Séparation Bien / Annonce (D-02, section 16.2) :
 * le bien décrit l'objet physique durable, l'annonce une offre datée.
 */

export interface GeoPointDto {
  lat: number;
  lng: number;
}

/** Localisation publique : un cercle d'environ 300 m, jamais la position exacte (RG-CON-02). */
export interface PublicArea {
  center: GeoPointDto;
  radiusMeters: number;
}

export interface ZoneRef {
  id: string;
  slug: string;
  level: string;
  nameFr: string;
  nameEn: string;
}

export interface MediaDto {
  id: string;
  kind: "photo" | "plan" | "video_link";
  /** Variantes WebP par largeur (320, 800, 1600) pour une photo ou un plan. */
  urls: Record<string, string> | null;
  externalUrl: string | null;
  position: number;
  altFr: string | null;
  altEn: string | null;
}

export interface SellerPublic {
  id: string;
  displayName: string;
  sellerType: SellerType;
  businessName: string | null;
  verificationLevel: VerificationLevel;
  memberSince: string;
}

/** Carte d'annonce dans les résultats de recherche. */
export interface ListingCard {
  id: string;
  slug: string;
  transaction: TransactionType;
  status: ListingStatus;
  title: string;
  priceXof: number;
  rentPeriod: RentPeriod | null;
  negotiable: boolean;
  typeCode: string;
  category: PropertyCategory;
  surfaceM2: number | null;
  landSurfaceM2: number | null;
  bedrooms: number | null;
  bathrooms: number | null;
  isFurnished: boolean | null;
  zone: ZoneRef;
  /** Chaîne des zones parentes, de la plus large à la plus précise (département → quartier). */
  zonePath: ZoneRef[];
  area: PublicArea;
  cover: MediaDto | null;
  photoCount: number;
  sellerVerificationLevel: VerificationLevel;
  publishedAt: string | null;
  confirmedAt: string | null;
  /** Distance en mètres, si la recherche porte sur une position. */
  distanceMeters: number | null;
}

export interface ListingSearchResult {
  items: ListingCard[];
  total: number;
  page: number;
  pageSize: number;
}

/** Point léger pour la carte (regroupement côté navigateur). */
export interface ListingMapPoint {
  id: string;
  slug: string;
  lat: number;
  lng: number;
  priceXof: number;
  transaction: TransactionType;
  rentPeriod: RentPeriod | null;
  typeCode: string;
  title: string;
  /** Miniature (320 px) pour l'aperçu au clic sur l'épingle. */
  thumbnail: string | null;
}

/** Fiche publique d'une annonce (M4). */
export interface ListingDetail extends ListingCard {
  description: string;
  advanceMonths: number | null;
  depositMonths: number | null;
  agencyFeeXof: number | null;
  floor: number | null;
  yearBuilt: number | null;
  condition: (typeof PROPERTY_CONDITIONS)[number] | null;
  landmark: string;
  amenities: string[];
  media: MediaDto[];
  seller: SellerPublic;
  viewCount: number;
  /** Faux si l'annonce est expirée, louée/vendue ou archivée : la page reste, avec un message. */
  available: boolean;
  /** Un justificatif de propriété a été accepté par la modération (niveau 2, M13). */
  propertyVerified: boolean;
}

/** Annonce vue par son vendeur : position exacte, motif de refus, signaux de contrôle. */
export interface SellerListing
  extends Omit<ListingDetail, "seller" | "available" | "area" | "distanceMeters" | "propertyVerified"> {
  propertyId: string;
  zone: ZoneRef;
  location: GeoPointDto | null;
  refusalReason: string | null;
  expiresAt: string | null;
  updatedAt: string;
  /** Champs manquants pour pouvoir soumettre l'annonce. */
  missing: string[];
  /** Avertissements non bloquants (doublon probable, prix inhabituel…). */
  warnings: string[];
}

/** Annonce dans la file de modération. */
export interface ModerationListing extends SellerListing {
  sellerId: string;
  seller: SellerPublic & { email: string };
  flags: string[];
  /** `url` : lien signé valable 5 minutes, réservé à la modération. */
  ownershipProofs: { id: string; docType: string; status: string; createdAt: string; url: string }[];
}

/** Décisions de modération d'une journée (fuseau du Bénin). « removed » : suspendues ou supprimées. */
export interface ModerationDayStats {
  /** Jour au format AAAA-MM-JJ. */
  date: string;
  approved: number;
  refused: number;
  removed: number;
}

export interface ModerationStats {
  days: ModerationDayStats[];
  totals: { approved: number; refused: number; removed: number };
}

/** Créneau d'une demande de visite. */
export interface VisitSlotDto {
  id: string;
  startsAt: string;
  proposedBy: "client" | "seller";
}

/** Demande de visite vue par le client ou par le vendeur (M10). */
export interface VisitRequestDto {
  id: string;
  status: (typeof import("./constants").VISIT_REQUEST_STATUSES)[number];
  /** Côté de la personne qui lit : client (demandeur) ou vendeur. */
  role: "client" | "seller";
  listing: { id: string; slug: string; title: string; cover: MediaDto | null; zonePath: ZoneRef[] };
  /** L'autre partie : le vendeur pour le client, le client pour le vendeur. */
  counterpart: { displayName: string; phone: string | null };
  message: string | null;
  sharePhone: boolean;
  slots: VisitSlotDto[];
  acceptedSlotId: string | null;
  refusalReason: string | null;
  /** Annulation : qui a annulé, motif choisi dans la liste et précision éventuelle. */
  cancellation: {
    by: "client" | "seller";
    reason: import("./schemas/visits").VisitCancelReason;
    note: string | null;
  } | null;
  createdAt: string;
  respondedAt: string | null;
  expiresAt: string;
  /** Révélé au client une fois la visite acceptée (RG-MSG-01) : repère et position exacte. */
  address: { landmark: string; location: GeoPointDto | null } | null;
}

/** Ce qui attend une réponse de la personne connectée (badges de l'en-tête). */
export interface VisitSummary {
  /** Demandes reçues en attente de réponse du vendeur. */
  sellerPending: number;
  /** Demandes envoyées où le vendeur a proposé d'autres créneaux. */
  clientToAnswer: number;
}
