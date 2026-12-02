import { Inject, Injectable } from "@nestjs/common";
import type { ListingMapPoint, ListingMapQuery, ListingQuery, ListingSearchResult } from "@immobile/shared";
import { and, asc, count, desc, eq, gte, inArray, isNull, lte, or, sql, type SQL } from "drizzle-orm";
import { DATABASE, type Database } from "../database/database.module";
import { listings, properties, propertyAmenities, propertyTypes, sellerProfiles, users } from "../database/schema";
import type { GeoPoint } from "../database/schema/columns";
import { ListingReadService, publicVisibility, type ListingRow } from "./listing-read.service";
import { ZoneTreeService } from "./zone-tree.service";

type Filters = Omit<ListingQuery, "sort" | "page" | "pageSize">;

const point = (lat: number, lng: number) =>
  sql`ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography`;

/** Recherche publique (M3) : uniquement les annonces visibles, filtres reflétés dans l'URL. */
@Injectable()
export class ListingSearchService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly read: ListingReadService,
    private readonly zones: ZoneTreeService,
  ) {}

  /** Conditions SQL des filtres ; null si la zone demandée n'existe pas (aucun résultat possible). */
  private async conditions(filters: Filters): Promise<SQL[] | null> {
    const where: SQL[] = [publicVisibility()];
    if (filters.transaction) where.push(eq(listings.transaction, filters.transaction));
    if (filters.zone) {
      const ids = await this.zones.expand(filters.zone);
      if (!ids) return null;
      where.push(inArray(properties.zoneId, ids));
    }
    if (filters.type?.length) where.push(inArray(properties.typeCode, filters.type));
    if (filters.category) where.push(eq(propertyTypes.category, filters.category));
    if (filters.minPrice !== undefined) where.push(gte(listings.priceXof, filters.minPrice));
    if (filters.maxPrice !== undefined) where.push(lte(listings.priceXof, filters.maxPrice));
    const surface = sql`coalesce(${properties.surfaceM2}, ${properties.landSurfaceM2})`;
    if (filters.minSurface !== undefined) where.push(sql`${surface} >= ${filters.minSurface}`);
    if (filters.maxSurface !== undefined) where.push(sql`${surface} <= ${filters.maxSurface}`);
    if (filters.minBedrooms !== undefined) where.push(gte(properties.bedrooms, filters.minBedrooms));
    if (filters.minBathrooms !== undefined) where.push(gte(properties.bathrooms, filters.minBathrooms));
    if (filters.condition) where.push(eq(properties.condition, filters.condition));
    if (filters.furnished !== undefined) where.push(eq(properties.isFurnished, filters.furnished));
    if (filters.maxAdvanceMonths !== undefined) {
      where.push(sql`coalesce(${listings.advanceMonths}, 0) <= ${filters.maxAdvanceMonths}`);
    }
    if (filters.maxDepositMonths !== undefined) {
      where.push(sql`coalesce(${listings.depositMonths}, 0) <= ${filters.maxDepositMonths}`);
    }
    if (filters.verified) where.push(gte(sellerProfiles.verificationLevel, 1));
    if (filters.noAgencyFee) where.push(or(isNull(listings.agencyFeeXof), eq(listings.agencyFeeXof, 0))!);
    if (filters.publishedWithinDays !== undefined) {
      where.push(
        sql`coalesce(${listings.confirmedAt}, ${listings.publishedAt}) >= now() - make_interval(days => ${filters.publishedWithinDays})`,
      );
    }
    if (filters.amenities?.length) {
      // Toutes les commodités demandées doivent être présentes.
      where.push(
        sql`(select count(*) from ${propertyAmenities} pa where pa.property_id = ${properties.id} and pa.amenity_code in ${filters.amenities}) = ${filters.amenities.length}`,
      );
    }
    // La position publique (floutée) sert aux filtres géographiques : jamais la position exacte.
    if (filters.bbox) {
      const { west, south, east, north } = filters.bbox;
      where.push(
        sql`ST_Intersects(${properties.publicLocation}, ST_MakeEnvelope(${west}, ${south}, ${east}, ${north}, 4326)::geography)`,
      );
    }
    if (filters.lat !== undefined && filters.lng !== undefined) {
      const radius = (filters.radiusKm ?? 5) * 1000;
      where.push(sql`ST_DWithin(${properties.publicLocation}, ${point(filters.lat, filters.lng)}, ${radius})`);
    }
    return where;
  }

  async search(query: ListingQuery): Promise<ListingSearchResult> {
    const { sort, page, pageSize, ...filters } = query;
    const where = await this.conditions(filters);
    if (!where) return { items: [], total: 0, page, pageSize };

    const distance =
      filters.lat !== undefined && filters.lng !== undefined
        ? sql<number>`ST_Distance(${properties.publicLocation}, ${point(filters.lat, filters.lng)})`
        : null;
    // Les annonces disponibles passent avant celles « sous offre » ou « louées / vendues ».
    const availableFirst = sql`case ${listings.status} when 'published' then 0 when 'under_offer' then 1 else 2 end`;
    const freshness = sql`coalesce(${listings.confirmedAt}, ${listings.publishedAt})`;
    const order: SQL[] = {
      relevance: [asc(availableFirst), desc(freshness)],
      recent: [desc(listings.publishedAt)],
      price_asc: [asc(listings.priceXof)],
      price_desc: [desc(listings.priceXof)],
      distance: distance ? [asc(distance)] : [desc(freshness)],
    }[sort];

    const [rows, [{ total }]] = await Promise.all([
      this.read
        .baseQuery()
        .where(and(...where))
        .orderBy(...order, desc(listings.id))
        .limit(pageSize)
        .offset((page - 1) * pageSize),
      this.db
        .select({ total: count() })
        .from(listings)
        .innerJoin(properties, eq(properties.id, listings.propertyId))
        .innerJoin(propertyTypes, eq(propertyTypes.code, properties.typeCode))
        .innerJoin(sellerProfiles, eq(sellerProfiles.userId, listings.sellerId))
        .innerJoin(users, eq(users.id, listings.sellerId))
        .where(and(...where)),
    ]);

    let items = rows as ListingRow[];
    if (distance && filters.lat !== undefined && filters.lng !== undefined) {
      items = items.map((row) => ({
        ...row,
        distanceMeters: distanceBetween(row.publicLocation as GeoPoint | null, filters.lat!, filters.lng!),
      }));
    }
    return { items: await this.read.toCards(items), total, page, pageSize };
  }

  /** Points légers de la carte (M7), plafonnés : le regroupement se fait dans le navigateur. */
  async mapPoints(query: ListingMapQuery): Promise<ListingMapPoint[]> {
    const { limit, ...filters } = query;
    const where = await this.conditions(filters);
    if (!where) return [];
    const rows = await this.read
      .baseQuery()
      .where(and(...where))
      .orderBy(desc(sql`coalesce(${listings.confirmedAt}, ${listings.publishedAt})`))
      .limit(limit);
    const media = await this.read.mediaFor([...new Set(rows.map((row) => row.propertyId))]);
    return rows
      .filter((row) => row.publicLocation)
      .map((row) => {
        const center = row.publicLocation as GeoPoint;
        const cover = (media.get(row.propertyId) ?? []).find((m) => m.kind === "photo");
        return {
          id: row.id,
          slug: row.slug,
          lat: center.lat,
          lng: center.lng,
          priceXof: row.priceXof ?? 0,
          transaction: row.transaction,
          rentPeriod: (row.rentPeriod as "month" | "year" | null) ?? null,
          typeCode: row.typeCode,
          title: row.title,
          thumbnail: cover ? (this.read.toMediaDto(cover).urls?.["320"] ?? null) : null,
        };
      });
  }
}

/** Distance approximative (formule de haversine), en mètres, arrondie à la dizaine. */
function distanceBetween(center: GeoPoint | null, lat: number, lng: number): number | null {
  if (!center) return null;
  const rad = Math.PI / 180;
  const dLat = (center.lat - lat) * rad;
  const dLng = (center.lng - lng) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat * rad) * Math.cos(center.lat * rad) * Math.sin(dLng / 2) ** 2;
  return Math.round((6_371_000 * 2 * Math.asin(Math.sqrt(a))) / 10) * 10;
}
