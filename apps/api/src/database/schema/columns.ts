import { sql, type SQL } from "drizzle-orm";
import { customType, timestamp, uuid } from "drizzle-orm/pg-core";

export interface GeoPoint {
  lat: number;
  lng: number;
}

/**
 * Décode un point PostGIS renvoyé au format EWKB hexadécimal
 * (ordre des octets, type avec drapeau SRID, SRID, X = longitude, Y = latitude).
 */
export function parseEwkbPoint(hex: string): GeoPoint {
  const buffer = Buffer.from(hex, "hex");
  const littleEndian = buffer.readUInt8(0) === 1;
  const readUInt32 = (offset: number) =>
    littleEndian ? buffer.readUInt32LE(offset) : buffer.readUInt32BE(offset);
  const readDouble = (offset: number) =>
    littleEndian ? buffer.readDoubleLE(offset) : buffer.readDoubleBE(offset);
  const type = readUInt32(1);
  const hasSrid = (type & 0x20000000) !== 0;
  if ((type & 0xff) !== 1) {
    throw new Error("La valeur PostGIS n'est pas un point.");
  }
  const offset = hasSrid ? 9 : 5;
  return { lng: readDouble(offset), lat: readDouble(offset + 8) };
}

/**
 * Point géographique WGS 84 (geography(Point, 4326)), section 16.1.
 *
 * Attention : drizzle-kit 0.31 met le type « geography(...) » entre guillemets
 * dans les migrations générées. Après `pnpm db:generate`, retirez ces guillemets
 * dans le fichier SQL produit (voir la migration 0001).
 */
export const geographyPoint = customType<{ data: GeoPoint; driverData: string }>({
  dataType() {
    return "geography(Point, 4326)";
  },
  toDriver(value: GeoPoint): SQL {
    return sql`ST_SetSRID(ST_MakePoint(${value.lng}, ${value.lat}), 4326)::geography`;
  },
  fromDriver(value: string): GeoPoint {
    return parseEwkbPoint(value);
  },
});

/** Contour d'une zone administrative, saisi en GeoJSON (MultiPolygon). */
export const geographyMultiPolygon = customType<{ data: string; driverData: string }>({
  dataType() {
    return "geography(MultiPolygon, 4326)";
  },
  toDriver(geoJson: string): SQL {
    return sql`ST_Multi(ST_GeomFromGeoJSON(${geoJson}))::geography`;
  },
});

export const id = () => uuid("id").primaryKey().defaultRandom();

/** Horodatages en UTC (RG-GEN-06). */
export const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
export const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());
/** Suppression logique (RG-GEN-02). */
export const deletedAt = () => timestamp("deleted_at", { withTimezone: true });
export const ts = (name: string) => timestamp(name, { withTimezone: true });
/** Horodatage obligatoire renseigné à l'insertion, sous un nom de colonne explicite. */
export const stampedAt = (name: string) =>
  timestamp(name, { withTimezone: true }).notNull().defaultNow();
