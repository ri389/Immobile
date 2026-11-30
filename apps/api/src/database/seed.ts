import { DEFAULT_SETTINGS } from "@immobile/shared";
import { and, eq, isNull } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { loadEnv } from "../config/env";
import * as schema from "./schema";
import { AMENITIES, PROPERTY_TYPES, ROLES, type SeedZone, ZONES } from "./seed-data";

type Db = NodePgDatabase<typeof schema>;

async function upsertZone(db: Db, zone: SeedZone, parentId: string | null): Promise<number> {
  const { zones } = schema;
  const parentCondition = parentId ? eq(zones.parentId, parentId) : isNull(zones.parentId);
  const [existing] = await db
    .select({ id: zones.id })
    .from(zones)
    .where(and(parentCondition, eq(zones.slug, zone.slug)));

  let id = existing?.id;
  if (!id) {
    const [inserted] = await db
      .insert(zones)
      .values({
        parentId,
        slug: zone.slug,
        level: zone.level,
        nameFr: zone.nameFr,
        nameEn: zone.nameEn ?? zone.nameFr,
        centroid: zone.centroid,
      })
      .returning({ id: zones.id });
    id = inserted!.id;
  }

  let count = 1;
  for (const child of zone.children ?? []) {
    count += await upsertZone(db, child, id);
  }
  return count;
}

/** Données de référence idempotentes (pnpm db:seed). Aucune donnée personnelle. */
async function main() {
  const env = loadEnv();
  const pool = new Pool({ connectionString: env.DATABASE_URL, max: 1 });
  const db = drizzle(pool, { schema });
  try {
    await db.insert(schema.roles).values(ROLES).onConflictDoNothing();
    await db
      .insert(schema.propertyTypes)
      .values(PROPERTY_TYPES.map((type, position) => ({ ...type, position })))
      .onConflictDoNothing();
    await db
      .insert(schema.amenities)
      .values(AMENITIES.map((amenity, position) => ({ ...amenity, position })))
      .onConflictDoNothing();
    await db
      .insert(schema.settings)
      .values(Object.entries(DEFAULT_SETTINGS).map(([key, value]) => ({ key, value })))
      .onConflictDoNothing();

    let zoneCount = 0;
    for (const zone of ZONES) zoneCount += await upsertZone(db, zone, null);

    console.log(
      `Référentiels prêts : ${ROLES.length} rôles, ${PROPERTY_TYPES.length} types de biens, ` +
        `${AMENITIES.length} équipements, ${Object.keys(DEFAULT_SETTINGS).length} paramètres, ${zoneCount} zones.`,
    );
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
