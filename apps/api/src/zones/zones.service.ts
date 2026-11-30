import { Inject, Injectable } from "@nestjs/common";
import type { Zone, ZoneQuery } from "@immobile/shared";
import { and, asc, desc, eq, sql, type SQL } from "drizzle-orm";
import { DATABASE, type Database } from "../database/database.module";
import { zones } from "../database/schema";

@Injectable()
export class ZonesService {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  /** Suggestions de zones tolérantes aux accents et aux fautes (M3, index trigrammes). */
  async search(query: ZoneQuery): Promise<Zone[]> {
    const conditions: SQL[] = [eq(zones.isActive, true)];
    if (query.level) conditions.push(eq(zones.level, query.level));
    if (query.parentId) conditions.push(eq(zones.parentId, query.parentId));

    const term = query.q;
    if (term) {
      conditions.push(
        sql`(unaccent(${zones.nameFr}) ILIKE unaccent(${"%" + term + "%"}) OR unaccent(${zones.nameEn}) ILIKE unaccent(${"%" + term + "%"}) OR ${zones.nameFr} % ${term})`,
      );
    }

    return this.db
      .select({
        id: zones.id,
        parentId: zones.parentId,
        level: zones.level,
        slug: zones.slug,
        nameFr: zones.nameFr,
        nameEn: zones.nameEn,
      })
      .from(zones)
      .where(and(...conditions))
      .orderBy(
        ...(term ? [desc(sql`similarity(unaccent(${zones.nameFr}), unaccent(${term}))`)] : []),
        asc(zones.nameFr),
      )
      .limit(query.limit);
  }
}
