import { Inject, Injectable } from "@nestjs/common";
import type {
  ListingCard,
  ListingStatus,
  MediaDto,
  PropertyCategory,
  RentPeriod,
  TransactionType,
  VerificationLevel,
} from "@immobile/shared";
import { and, asc, eq, gt, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import { DATABASE, type Database } from "../database/database.module";
import { listings, media, properties, propertyTypes, sellerProfiles, users } from "../database/schema";
import type { GeoPoint } from "../database/schema/columns";
import { SettingsService } from "../settings/settings.service";
import { StorageService } from "../storage/storage.service";
import { ZoneTreeService } from "./zone-tree.service";

/** Statuts visibles dans la recherche et sur les fiches publiques (RG-REC-01, RG-REC-04). */
export const SEARCHABLE_STATUSES = ["published", "under_offer"] as const;
/** Une annonce louée ou vendue reste visible 7 jours avec sa mention (RG-REC-04). */
export const CLOSED_VISIBLE_DAYS = 7;

/** Colonnes communes à toutes les vues d'une annonce. */
export const listingColumns = {
  id: listings.id,
  propertyId: listings.propertyId,
  sellerId: listings.sellerId,
  slug: listings.slug,
  transaction: listings.transaction,
  status: listings.status,
  title: listings.title,
  description: listings.description,
  priceXof: listings.priceXof,
  rentPeriod: listings.rentPeriod,
  advanceMonths: listings.advanceMonths,
  depositMonths: listings.depositMonths,
  agencyFeeXof: listings.agencyFeeXof,
  negotiable: listings.negotiable,
  refusalReason: listings.refusalReason,
  publishedAt: listings.publishedAt,
  confirmedAt: listings.confirmedAt,
  expiresAt: listings.expiresAt,
  statusChangedAt: listings.statusChangedAt,
  reviewFlags: listings.reviewFlags,
  viewCount: listings.viewCount,
  createdAt: listings.createdAt,
  updatedAt: listings.updatedAt,
  deletedAt: listings.deletedAt,
  typeCode: properties.typeCode,
  category: propertyTypes.category,
  zoneId: properties.zoneId,
  location: properties.location,
  publicLocation: properties.publicLocation,
  landmark: properties.landmark,
  surfaceM2: properties.surfaceM2,
  landSurfaceM2: properties.landSurfaceM2,
  bedrooms: properties.bedrooms,
  bathrooms: properties.bathrooms,
  floor: properties.floor,
  yearBuilt: properties.yearBuilt,
  condition: properties.condition,
  isFurnished: properties.isFurnished,
  sellerLevel: sellerProfiles.verificationLevel,
  sellerStatus: users.status,
};

export type ListingRow = {
  [K in keyof typeof listingColumns]: (typeof listingColumns)[K]["_"]["notNull"] extends true
    ? (typeof listingColumns)[K]["_"]["data"]
    : (typeof listingColumns)[K]["_"]["data"] | null;
};

/** Annonce publiquement visible : publiée, sous offre, ou louée/vendue depuis moins de 7 jours. */
export function publicVisibility(): SQL {
  return and(
    isNull(listings.deletedAt),
    isNull(properties.deletedAt),
    eq(users.status, "active"),
    isNull(users.deletedAt),
    or(
      inArray(listings.status, [...SEARCHABLE_STATUSES]),
      and(
        eq(listings.status, "closed"),
        gt(listings.statusChangedAt, sql`now() - make_interval(days => ${CLOSED_VISIBLE_DAYS})`),
      ),
    ),
  )!;
}

export interface MediaRow {
  id: string;
  propertyId: string;
  kind: "photo" | "plan" | "video_link";
  storageKey: string | null;
  externalUrl: string | null;
  variants: unknown;
  position: number;
  altFr: string | null;
  altEn: string | null;
}

/** Requêtes et mise en forme communes aux vues publiques, vendeur et modération. */
@Injectable()
export class ListingReadService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly storage: StorageService,
    private readonly settings: SettingsService,
    private readonly zones: ZoneTreeService,
  ) {}

  /** Requête de base : annonce, bien, type, vendeur. */
  baseQuery() {
    return this.db
      .select(listingColumns)
      .from(listings)
      .innerJoin(properties, eq(properties.id, listings.propertyId))
      .innerJoin(propertyTypes, eq(propertyTypes.code, properties.typeCode))
      .innerJoin(sellerProfiles, eq(sellerProfiles.userId, listings.sellerId))
      .innerJoin(users, eq(users.id, listings.sellerId))
      .$dynamic();
  }

  async findById(id: string): Promise<ListingRow | null> {
    const [row] = await this.baseQuery().where(eq(listings.id, id));
    return (row as ListingRow | undefined) ?? null;
  }

  async mediaFor(propertyIds: string[]): Promise<Map<string, MediaRow[]>> {
    const grouped = new Map<string, MediaRow[]>();
    if (propertyIds.length === 0) return grouped;
    const rows = await this.db
      .select({
        id: media.id,
        propertyId: media.propertyId,
        kind: media.kind,
        storageKey: media.storageKey,
        externalUrl: media.externalUrl,
        variants: media.variants,
        position: media.position,
        altFr: media.altFr,
        altEn: media.altEn,
      })
      .from(media)
      .where(and(inArray(media.propertyId, propertyIds), isNull(media.deletedAt)))
      .orderBy(asc(media.position), asc(media.createdAt));
    for (const row of rows) grouped.set(row.propertyId, [...(grouped.get(row.propertyId) ?? []), row]);
    return grouped;
  }

  toMediaDto(row: MediaRow): MediaDto {
    const variants = (row.variants ?? null) as Record<string, string> | null;
    return {
      id: row.id,
      kind: row.kind,
      urls: variants
        ? Object.fromEntries(Object.entries(variants).map(([width, key]) => [width, this.storage.publicUrl(key)]))
        : null,
      externalUrl: row.externalUrl,
      position: row.position,
      altFr: row.altFr,
      altEn: row.altEn,
    };
  }

  /** Cartes d'annonces avec zone, couverture et nombre de photos. */
  async toCards(rows: (ListingRow & { distanceMeters?: number | null })[]): Promise<ListingCard[]> {
    const mediaByProperty = await this.mediaFor([...new Set(rows.map((row) => row.propertyId))]);
    const radius = await this.settings.get("location.publicBlurRadiusMeters");
    return Promise.all(
      rows.map(async (row) => {
        const photos = (mediaByProperty.get(row.propertyId) ?? []).filter((m) => m.kind === "photo");
        const zonePath = row.zoneId ? await this.zones.path(row.zoneId) : [];
        return {
          id: row.id,
          slug: row.slug,
          transaction: row.transaction as TransactionType,
          status: row.status as ListingStatus,
          title: row.title,
          priceXof: row.priceXof ?? 0,
          rentPeriod: (row.rentPeriod as RentPeriod | null) ?? null,
          negotiable: row.negotiable,
          typeCode: row.typeCode,
          category: row.category as PropertyCategory,
          surfaceM2: row.surfaceM2,
          landSurfaceM2: row.landSurfaceM2,
          bedrooms: row.bedrooms,
          bathrooms: row.bathrooms,
          isFurnished: row.isFurnished,
          zone: zonePath.at(-1) ?? { id: "", slug: "", level: "", nameFr: "", nameEn: "" },
          zonePath,
          area: {
            center: (row.publicLocation as GeoPoint | null) ?? { lat: 0, lng: 0 },
            radiusMeters: radius,
          },
          cover: photos[0] ? this.toMediaDto(photos[0]) : null,
          photoCount: photos.length,
          sellerVerificationLevel: row.sellerLevel as VerificationLevel,
          publishedAt: row.publishedAt?.toISOString() ?? null,
          confirmedAt: row.confirmedAt?.toISOString() ?? null,
          distanceMeters: row.distanceMeters ?? null,
        };
      }),
    );
  }
}
