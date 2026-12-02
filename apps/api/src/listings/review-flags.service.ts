import { Inject, Injectable } from "@nestjs/common";
import { detectFraudSignals } from "@immobile/shared";
import { sql } from "drizzle-orm";
import { DATABASE, type Database } from "../database/database.module";
import type { ListingRow } from "./listing-read.service";
import { ZoneTreeService } from "./zone-tree.service";

/** Écart maximal entre empreintes perceptuelles pour considérer deux photos comme identiques. */
const PHOTO_HAMMING_MAX = 4;
/** Nombre minimal d'annonces comparables pour juger un prix (sinon, pas de signal). */
const PRICE_SAMPLE_MIN = 5;
const PRICE_LOW_RATIO = 0.3;
const PRICE_HIGH_RATIO = 4;
/** Nouveau compte publiant massivement : plus de N annonces créées en 24 h. */
const BURST_PER_DAY = 5;
/** Tolérance de l'épingle autour du contour de la zone choisie (RG-GEO-02). */
const ZONE_TOLERANCE_METERS = 500;

export interface FlagResult {
  /** Signaux pour la modération (ils ne bloquent rien : section 7.13). */
  flags: string[];
  /** Avertissements montrés au vendeur (RG-ANN-04 : doublon de ses propres annonces). */
  warnings: string[];
}

/** Contrôles automatiques par règles, sans IA (sections 7.5 et 7.13). */
@Injectable()
export class ReviewFlagsService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly zones: ZoneTreeService,
  ) {}

  private async exists(query: ReturnType<typeof sql>): Promise<boolean> {
    const result = await this.db.execute<{ found: boolean }>(sql`select exists(${query}) as found`);
    return Boolean(result.rows[0]?.found);
  }

  async compute(row: ListingRow): Promise<FlagResult> {
    const flags: string[] = [];
    const warnings: string[] = [];

    if (detectFraudSignals(`${row.title}\n${row.description}`)) flags.push("fraud_keywords");

    const [previous] = (
      await this.db.execute<{ published: number; recent: number }>(sql`
        select
          count(*) filter (where published_at is not null and id <> ${row.id})::int as published,
          count(*) filter (where created_at > now() - interval '24 hours')::int as recent
        from listings where seller_id = ${row.sellerId}`)
    ).rows;
    if (!previous?.published) flags.push("first_listing");
    if ((previous?.recent ?? 0) > BURST_PER_DAY) flags.push("burst");

    if (row.location) {
      const surface = row.surfaceM2 ?? row.landSurfaceM2;
      // RG-ANN-04 : même vendeur, même type, coordonnées et surface très proches.
      const sameSeller = await this.exists(sql`
        select 1 from properties p
        where p.seller_id = ${row.sellerId} and p.id <> ${row.propertyId} and p.deleted_at is null
          and p.type_code = ${row.typeCode}
          and ST_DWithin(p.location, (select location from properties where id = ${row.propertyId}), 50)
          and (${surface}::numeric is null or coalesce(p.surface_m2, p.land_surface_m2) between ${surface}::numeric * 0.9 and ${surface}::numeric * 1.1)`);
      if (sameSeller) {
        flags.push("duplicate_same_seller");
        warnings.push("duplicate_same_seller");
      }
      // Doublon entre vendeurs différents : visible par la modération seulement.
      const otherSeller = await this.exists(sql`
        select 1 from properties p
        join listings l on l.property_id = p.id and l.deleted_at is null
          and l.status in ('pending', 'published', 'under_offer', 'suspended')
        where p.seller_id <> ${row.sellerId} and p.deleted_at is null and p.type_code = ${row.typeCode}
          and ST_DWithin(p.location, (select location from properties where id = ${row.propertyId}), 30)`);
      if (otherSeller) flags.push("duplicate_other_seller");

      // RG-GEO-02 : épingle dans la commune choisie, si son contour est connu.
      if (row.zoneId) {
        const outside = await this.exists(sql`
          select 1 from zones z
          where z.id = ${row.zoneId} and z.geom is not null
            and not ST_DWithin(z.geom, (select location from properties where id = ${row.propertyId}), ${ZONE_TOLERANCE_METERS})`);
        if (outside) flags.push("zone_mismatch");
      }
    }

    // RG-ANN-08 : prix très éloigné de la médiane locale (même commune, type et transaction).
    if (row.priceXof && row.zoneId) {
      const commune = await this.zones.commune(row.zoneId);
      const zoneIds = commune ? await this.zones.expand(commune.id) : null;
      if (zoneIds?.length) {
        const [stats] = (
          await this.db.execute<{ median: number | null; samples: number }>(sql`
            select percentile_cont(0.5) within group (order by l.price_xof)::float8 as median, count(*)::int as samples
            from listings l join properties p on p.id = l.property_id
            where l.id <> ${row.id} and l.status in ('published', 'under_offer') and l.deleted_at is null
              and l.transaction = ${row.transaction} and p.type_code = ${row.typeCode}
              and p.zone_id in ${zoneIds}`)
        ).rows;
        if (stats?.median && stats.samples >= PRICE_SAMPLE_MIN) {
          if (row.priceXof < stats.median * PRICE_LOW_RATIO) flags.push("price_low");
          if (row.priceXof > stats.median * PRICE_HIGH_RATIO) flags.push("price_high");
        }
      }
    }

    // Photos déjà utilisées par un autre vendeur (empreinte perceptuelle, section 7.6).
    const reused = await this.exists(sql`
      select 1 from media mine
      join media other on other.phash is not null and other.deleted_at is null and other.property_id <> mine.property_id
      join properties op on op.id = other.property_id and op.seller_id <> ${row.sellerId}
      where mine.property_id = ${row.propertyId} and mine.deleted_at is null and mine.phash is not null
        and bit_count((mine.phash # other.phash)::bit(64)) <= ${PHOTO_HAMMING_MAX}`);
    if (reused) flags.push("reused_photo");

    return { flags, warnings };
  }
}
