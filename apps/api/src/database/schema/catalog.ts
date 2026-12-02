import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  smallint,
  text,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { createdAt, deletedAt, geographyMultiPolygon, geographyPoint, id, ts, updatedAt, stampedAt } from "./columns";
import {
  listingStatusEnum,
  mediaKindEnum,
  propertyCategoryEnum,
  propertyConditionEnum,
  transactionTypeEnum,
  zoneLevelEnum,
} from "./enums";
import { sellerProfiles, users } from "./users";

/** Référentiel administratif hiérarchique : département > commune > arrondissement > quartier (M7). */
export const zones = pgTable(
  "zones",
  {
    id: id(),
    parentId: uuid("parent_id").references((): AnyPgColumn => zones.id),
    level: zoneLevelEnum("level").notNull(),
    slug: varchar("slug", { length: 120 }).notNull(),
    nameFr: varchar("name_fr", { length: 120 }).notNull(),
    nameEn: varchar("name_en", { length: 120 }).notNull(),
    geom: geographyMultiPolygon("geom"),
    centroid: geographyPoint("centroid"),
    /** Les valeurs utilisées ne sont jamais supprimées, seulement désactivées (16.5-6). */
    isActive: boolean("is_active").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("zones_parent_slug_uq").on(sql`coalesce(${t.parentId}, '00000000-0000-0000-0000-000000000000'::uuid)`, t.slug),
    index("zones_parent_idx").on(t.parentId),
    index("zones_geom_gist").using("gist", t.geom),
    index("zones_name_fr_trgm").using("gin", sql`${t.nameFr} gin_trgm_ops`),
    index("zones_name_en_trgm").using("gin", sql`${t.nameEn} gin_trgm_ops`),
  ],
);

/** Types de biens : clé stable et deux libellés (M17). */
export const propertyTypes = pgTable("property_types", {
  code: varchar("code", { length: 40 }).primaryKey(),
  category: propertyCategoryEnum("category").notNull(),
  labelFr: varchar("label_fr", { length: 80 }).notNull(),
  labelEn: varchar("label_en", { length: 80 }).notNull(),
  position: smallint("position").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
});

export const amenities = pgTable("amenities", {
  code: varchar("code", { length: 40 }).primaryKey(),
  labelFr: varchar("label_fr", { length: 80 }).notNull(),
  labelEn: varchar("label_en", { length: 80 }).notNull(),
  position: smallint("position").notNull().default(0),
  isActive: boolean("is_active").notNull().default(true),
});

/** Bien : objet physique durable (D-02). La position exacte n'est jamais publique (RG-CON-02). */
export const properties = pgTable(
  "properties",
  {
    id: id(),
    sellerId: uuid("seller_id")
      .notNull()
      .references(() => sellerProfiles.userId),
    typeCode: varchar("type_code", { length: 40 })
      .notNull()
      .references(() => propertyTypes.code),
    /** Zone, position et repère peuvent manquer dans un brouillon ; la soumission les exige (M5). */
    zoneId: uuid("zone_id").references(() => zones.id),
    location: geographyPoint("location"),
    /**
     * Centre du cercle public (RG-CON-02), décalé une fois pour toutes de la position exacte.
     * Un décalage recalculé à chaque affichage se moyennerait et révélerait l'adresse.
     */
    publicLocation: geographyPoint("public_location"),
    /** Repère textuel obligatoire, ex. « à 200 m de la pharmacie… » (M5). */
    landmark: varchar("landmark", { length: 200 }),
    surfaceM2: numeric("surface_m2", { precision: 10, scale: 2, mode: "number" }),
    landSurfaceM2: numeric("land_surface_m2", { precision: 12, scale: 2, mode: "number" }),
    bedrooms: smallint("bedrooms"),
    bathrooms: smallint("bathrooms"),
    floor: smallint("floor"),
    yearBuilt: smallint("year_built"),
    condition: propertyConditionEnum("condition"),
    isFurnished: boolean("is_furnished"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [
    index("properties_location_gist").using("gist", t.location),
    index("properties_public_location_gist").using("gist", t.publicLocation),
    index("properties_zone_idx").on(t.zoneId),
    index("properties_seller_idx").on(t.sellerId),
    check("properties_surface_ck", sql`${t.surfaceM2} IS NULL OR ${t.surfaceM2} > 0`),
    check("properties_land_surface_ck", sql`${t.landSurfaceM2} IS NULL OR ${t.landSurfaceM2} > 0`),
    check(
      "properties_counts_ck",
      sql`coalesce(${t.bedrooms}, 0) >= 0 AND coalesce(${t.bathrooms}, 0) >= 0`,
    ),
  ],
);

export const propertyAmenities = pgTable(
  "property_amenities",
  {
    propertyId: uuid("property_id")
      .notNull()
      .references(() => properties.id),
    amenityCode: varchar("amenity_code", { length: 40 })
      .notNull()
      .references(() => amenities.code),
  },
  (t) => [primaryKey({ columns: [t.propertyId, t.amenityCode] })],
);

/** Annonce : offre datée portant sur un bien (D-02, section 7.5). */
export const listings = pgTable(
  "listings",
  {
    id: id(),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => properties.id),
    sellerId: uuid("seller_id")
      .notNull()
      .references(() => sellerProfiles.userId),
    transaction: transactionTypeEnum("transaction").notNull(),
    title: varchar("title", { length: 100 }).notNull(),
    description: text("description").notNull(),
    /** Absent seulement dans un brouillon. */
    priceXof: bigint("price_xof", { mode: "number" }),
    rentPeriod: varchar("rent_period", { length: 10 }),
    advanceMonths: smallint("advance_months"),
    depositMonths: smallint("deposit_months"),
    agencyFeeXof: bigint("agency_fee_xof", { mode: "number" }),
    negotiable: boolean("negotiable").notNull().default(false),
    status: listingStatusEnum("status").notNull().default("draft"),
    refusalReason: text("refusal_reason"),
    slug: varchar("slug", { length: 160 }).notNull().unique(),
    publishedAt: ts("published_at"),
    confirmedAt: ts("confirmed_at"),
    expiresAt: ts("expires_at"),
    /** Renseigné pour une annonce assistée (M16). */
    createdByStaffId: uuid("created_by_staff_id").references(() => users.id),
    /** Dernier changement de statut ; sert notamment au délai d'affichage « louée / vendue » (RG-REC-04). */
    statusChangedAt: ts("status_changed_at"),
    /** Signaux pour la modération : doublon, prix inhabituel, photo réutilisée, mots suspects… */
    reviewFlags: text("review_flags").array().notNull().default(sql`'{}'::text[]`),
    /** Dernier rappel d'expiration envoyé (7 ou 3 jours avant), pour ne pas le répéter (RG-ANN-03). */
    lastExpiryReminderDays: smallint("last_expiry_reminder_days"),
    viewCount: integer("view_count").notNull().default(0),
    trustScore: smallint("trust_score"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [
    check("listings_price_ck", sql`${t.priceXof} > 0 OR (${t.priceXof} IS NULL AND ${t.status} = 'draft')`),
    check("listings_agency_fee_ck", sql`${t.agencyFeeXof} IS NULL OR ${t.agencyFeeXof} >= 0`),
    check(
      "listings_title_length_ck",
      sql`char_length(${t.title}) BETWEEN 30 AND 100 OR ${t.status} = 'draft'`,
    ),
    check(
      "listings_description_length_ck",
      sql`char_length(${t.description}) >= 50 OR ${t.status} = 'draft'`,
    ),
    // Une seule annonce active par (bien, type de transaction), imposée par la base (16.2).
    uniqueIndex("listings_active_property_transaction_uq")
      .on(t.propertyId, t.transaction)
      .where(sql`${t.status} IN ('pending', 'published', 'suspended', 'under_offer')`),
    index("listings_status_published_idx").on(t.status, t.publishedAt),
    index("listings_search_idx").on(t.status, t.transaction, t.priceXof),
    index("listings_seller_idx").on(t.sellerId),
    index("listings_expires_idx").on(t.expiresAt).where(sql`${t.status} = 'published'`),
    index("listings_fulltext_idx").using(
      "gin",
      sql`to_tsvector('french', ${t.title} || ' ' || ${t.description})`,
    ),
  ],
);

/** Historique des versions d'une annonce (RG-GEN-01, écran « historique des versions »). */
export const listingVersions = pgTable(
  "listing_versions",
  {
    id: id(),
    listingId: uuid("listing_id")
      .notNull()
      .references(() => listings.id),
    version: integer("version").notNull(),
    snapshot: jsonb("snapshot").notNull(),
    changedBy: uuid("changed_by").references(() => users.id),
    changedAt: stampedAt("changed_at"),
  },
  (t) => [uniqueIndex("listing_versions_uq").on(t.listingId, t.version)],
);

/** Médias du bien (M6). L'empreinte perceptuelle détecte les photos réutilisées. */
export const media = pgTable(
  "media",
  {
    id: id(),
    propertyId: uuid("property_id")
      .notNull()
      .references(() => properties.id),
    kind: mediaKindEnum("kind").notNull(),
    storageKey: text("storage_key"),
    externalUrl: text("external_url"),
    variants: jsonb("variants"),
    phash: bigint("phash", { mode: "bigint" }),
    position: smallint("position").notNull().default(0),
    altFr: varchar("alt_fr", { length: 200 }),
    altEn: varchar("alt_en", { length: 200 }),
    createdAt: createdAt(),
    deletedAt: deletedAt(),
  },
  (t) => [
    index("media_phash_idx").on(t.phash),
    index("media_property_position_idx").on(t.propertyId, t.position),
    check(
      "media_source_ck",
      sql`(${t.kind} = 'video_link' AND ${t.externalUrl} IS NOT NULL) OR (${t.kind} <> 'video_link' AND ${t.storageKey} IS NOT NULL)`,
    ),
  ],
);
