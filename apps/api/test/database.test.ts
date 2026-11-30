import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadEnv } from "../src/config/env";
import * as schema from "../src/database/schema";

/**
 * Vérifie que les règles critiques sont imposées par la base elle-même (section 16.5).
 * Chaque test s'exécute dans une transaction annulée : la base reste propre.
 */
describe("Contraintes de la base", () => {
  const pool = new Pool({ connectionString: loadEnv().DATABASE_URL, max: 2 });
  const db = drizzle(pool, { schema });
  class Rollback extends Error {}

  async function inRollback(fn: (tx: typeof db) => Promise<void>) {
    await db
      .transaction(async (tx) => {
        await fn(tx as unknown as typeof db);
        throw new Rollback();
      })
      .catch((error: unknown) => {
        if (!(error instanceof Rollback)) throw error;
      });
  }

  async function createSellerWithProperty(tx: typeof db) {
    const [user] = await tx
      .insert(schema.users)
      .values({ email: `vendeur-${crypto.randomUUID()}@exemple.bj`, passwordHash: "x" })
      .returning();
    await tx.insert(schema.sellerProfiles).values({ userId: user!.id });
    const [zone] = await tx.select().from(schema.zones).where(sql`slug = 'fidjrosse'`);
    const [property] = await tx
      .insert(schema.properties)
      .values({
        sellerId: user!.id,
        typeCode: "apartment",
        zoneId: zone!.id,
        location: { lat: 6.3528, lng: 2.3753 },
        landmark: "À 200 m de la plage",
        surfaceM2: 82,
      })
      .returning();
    return { user: user!, property: property! };
  }

  const listing = (propertyId: string, sellerId: string, status: "published" | "archived") => ({
    propertyId,
    sellerId,
    transaction: "rent" as const,
    title: "Appartement lumineux près de la plage",
    description: "Appartement de deux chambres, salon spacieux, proche de la plage de Fidjrossè.",
    priceXof: 180000,
    status,
    slug: `annonce-${crypto.randomUUID()}`,
  });

  beforeAll(async () => {
    await db.execute(sql`select 1`);
  });

  afterAll(async () => {
    await pool.end();
  });

  it("conserve la position géographique d'un bien", async () => {
    await inRollback(async (tx) => {
      const { property } = await createSellerWithProperty(tx);
      expect(property.location).toEqual({ lat: 6.3528, lng: 2.3753 });
    });
  });

  it("refuse deux annonces actives pour le même bien et la même transaction", async () => {
    await inRollback(async (tx) => {
      const { user, property } = await createSellerWithProperty(tx);
      await tx.insert(schema.listings).values(listing(property.id, user.id, "published"));
      await expect(
        tx.transaction((nested) =>
          nested.insert(schema.listings).values(listing(property.id, user.id, "published")),
        ),
      ).rejects.toThrow();
      // Une annonce archivée du même bien reste possible (historique).
      await tx.insert(schema.listings).values(listing(property.id, user.id, "archived"));
    });
  });

  it("refuse deux comptes avec le même e-mail, quelle que soit la casse", async () => {
    await inRollback(async (tx) => {
      await tx.insert(schema.users).values({ email: "doublon@exemple.bj", passwordHash: "x" });
      await expect(
        tx.transaction((nested) =>
          nested.insert(schema.users).values({ email: "DOUBLON@exemple.bj", passwordHash: "x" }),
        ),
      ).rejects.toThrow();
    });
  });

  it("interdit de modifier ou supprimer le journal d'audit", async () => {
    await inRollback(async (tx) => {
      await tx.insert(schema.auditLogs).values({ action: "test", entityType: "test" });
      await expect(
        tx.transaction((nested) => nested.execute(sql`update audit_logs set action = 'falsifie'`)),
      ).rejects.toThrow();
      await expect(
        tx.transaction((nested) => nested.execute(sql`delete from audit_logs`)),
      ).rejects.toThrow();
    });
  });
});
