import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import {
  detectContactDetails,
  LEGAL_DOCUMENTS_VERSION,
  LISTING_DESCRIPTION_MIN,
  LISTING_TITLE_MAX,
  LISTING_TITLE_MIN,
  listingSlug,
} from "@immobile/shared";
import { and, eq, inArray, like } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { hashPassword } from "../auth/password";
import { loadEnv } from "../config/env";
import { blurLocation } from "../listings/listing-rules";
import { encodeVariants, perceptualHash } from "../listings/media.service";
import { StorageService } from "../storage/storage.service";
import * as schema from "./schema";
import type { GeoPoint } from "./schema/columns";
import {
  DEMO_ACCOUNTS,
  DEMO_EMAIL_DOMAIN,
  DEMO_LISTINGS,
  DEMO_PASSWORD,
  DEMO_PLACES,
  type DemoListingSeed,
  type DemoPhoto,
} from "./seed-demo-data";

type Db = NodePgDatabase<typeof schema>;

const DAY_MS = 86_400_000;
const LIFETIME_DAYS = 60;
const PHOTOS_DIR = resolve(__dirname, "../../../web/public/photos");

const emailOf = (key: string) => `${key}@${DEMO_EMAIL_DOMAIN}`;

/** Décale un point de `east` mètres vers l'est et `north` mètres vers le nord. */
function shift(point: GeoPoint, [east, north]: [number, number]): GeoPoint {
  return {
    lat: point.lat + north / 111_320,
    lng: point.lng + east / (111_320 * Math.cos((point.lat * Math.PI) / 180)),
  };
}

/** Générateur pseudo-aléatoire reproductible : même cercle public à chaque amorçage. */
function seededRandom(seed: string) {
  let state = [...seed].reduce((acc, char) => (acc * 31 + char.charCodeAt(0)) >>> 0, 7);
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

/** Les données de démonstration respectent les mêmes règles qu'une saisie réelle. */
function validate(listing: DemoListingSeed) {
  const problems: string[] = [];
  if (listing.title.length < LISTING_TITLE_MIN || listing.title.length > LISTING_TITLE_MAX) {
    problems.push(`titre de ${listing.title.length} caractères`);
  }
  if (listing.description.length < LISTING_DESCRIPTION_MIN) problems.push("description trop courte");
  const contacts = detectContactDetails(`${listing.title}\n${listing.description}`);
  if (contacts.length) problems.push(`coordonnées détectées (${contacts.join(", ")})`);
  if (!DEMO_PLACES[listing.zone]) problems.push(`repère inconnu « ${listing.zone} »`);
  if (problems.length) throw new Error(`Annonce de démonstration ${listing.key} invalide : ${problems.join(" ; ")}.`);
}

async function reset(db: Db, storage: StorageService) {
  const demoUsers = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(like(schema.users.email, `%@${DEMO_EMAIL_DOMAIN}`));
  const ids = demoUsers.map((user) => user.id);
  if (ids.length === 0) return console.log("Aucune donnée de démonstration à supprimer.");

  const props = await db.select({ id: schema.properties.id }).from(schema.properties).where(inArray(schema.properties.sellerId, ids));
  const propertyIds = props.map((p) => p.id);
  const listingIds = (
    await db.select({ id: schema.listings.id }).from(schema.listings).where(inArray(schema.listings.sellerId, ids))
  ).map((l) => l.id);

  if (listingIds.length) {
    await db.delete(schema.listingEvents).where(inArray(schema.listingEvents.listingId, listingIds));
    await db.delete(schema.listingVersions).where(inArray(schema.listingVersions.listingId, listingIds));
    await db.delete(schema.listings).where(inArray(schema.listings.id, listingIds));
  }
  if (propertyIds.length) {
    const files = await db.select({ variants: schema.media.variants }).from(schema.media).where(inArray(schema.media.propertyId, propertyIds));
    for (const file of files) {
      for (const key of Object.values((file.variants ?? {}) as Record<string, string>)) await storage.deletePublic(key);
    }
    await db.delete(schema.media).where(inArray(schema.media.propertyId, propertyIds));
    await db.delete(schema.propertyAmenities).where(inArray(schema.propertyAmenities.propertyId, propertyIds));
    const proofs = await db
      .select({ key: schema.ownershipProofs.storageKey })
      .from(schema.ownershipProofs)
      .where(inArray(schema.ownershipProofs.propertyId, propertyIds));
    for (const proof of proofs) await storage.deletePrivate(proof.key);
    await db.delete(schema.ownershipProofs).where(inArray(schema.ownershipProofs.propertyId, propertyIds));
    await db.delete(schema.properties).where(inArray(schema.properties.id, propertyIds));
  }
  for (const table of [schema.sellerProfiles, schema.sessions, schema.emailTokens, schema.consents, schema.userRoles, schema.profiles]) {
    await db.delete(table).where(inArray(table.userId, ids));
  }
  let kept = 0;
  for (const id of ids) {
    // Un compte cité dans le journal d'audit (non modifiable) ne peut pas être supprimé : on le garde.
    await db
      .delete(schema.users)
      .where(eq(schema.users.id, id))
      .catch(() => kept++);
  }
  console.log(
    `Démonstration supprimée : ${listingIds.length} annonces, ${ids.length - kept} comptes` +
      (kept ? ` (${kept} compte(s) conservé(s) car cité(s) dans le journal d'audit).` : "."),
  );
}

async function seedAccounts(db: Db) {
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  const roleRows = await db.select().from(schema.roles);
  if (roleRows.length === 0) throw new Error("Référentiels absents : lancez d'abord pnpm db:seed.");
  const roleId = new Map(roleRows.map((role) => [role.code, role.id]));
  const userIds = new Map<string, string>();

  for (const account of DEMO_ACCOUNTS) {
    const email = emailOf(account.key);
    let [user] = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, email));
    if (!user) {
      [user] = await db
        .insert(schema.users)
        .values({ email, passwordHash, status: "active", emailVerifiedAt: new Date(), locale: "fr" })
        .returning({ id: schema.users.id });
      await db.insert(schema.profiles).values({ userId: user!.id, displayName: account.displayName });
      await db.insert(schema.consents).values([
        { userId: user!.id, kind: "terms", version: LEGAL_DOCUMENTS_VERSION },
        { userId: user!.id, kind: "privacy", version: LEGAL_DOCUMENTS_VERSION },
      ]);
    } else {
      // Mot de passe et blocage remis à zéro : les comptes de démonstration restent utilisables.
      await db
        .update(schema.users)
        .set({ passwordHash, status: "active", failedLoginCount: 0, lockedUntil: null })
        .where(eq(schema.users.id, user.id));
    }
    await db
      .insert(schema.userRoles)
      .values(account.roles.map((code) => ({ userId: user!.id, roleId: roleId.get(code)! })))
      .onConflictDoNothing();
    if (account.seller) {
      await db
        .insert(schema.sellerProfiles)
        .values({
          userId: user!.id,
          sellerType: account.seller.sellerType,
          businessName: account.seller.businessName ?? null,
          verificationLevel: account.seller.verificationLevel,
        })
        .onConflictDoUpdate({
          target: schema.sellerProfiles.userId,
          set: { verificationLevel: account.seller.verificationLevel },
        });
    }
    userIds.set(account.key, user!.id);
  }
  return userIds;
}

async function seedListings(db: Db, storage: StorageService, sellers: Map<string, string>, radius: number) {
  const zones = await db.select({ id: schema.zones.id, slug: schema.zones.slug }).from(schema.zones);
  const zoneId = new Map(zones.map((zone) => [zone.slug, zone.id]));
  const encoded = new Map<DemoPhoto, { variants: Map<number, Buffer>; phash: bigint }>();
  const photo = async (name: DemoPhoto) => {
    if (!encoded.has(name)) {
      const source = await readFile(resolve(PHOTOS_DIR, `${name}.jpg`));
      encoded.set(name, { variants: await encodeVariants(source), phash: await perceptualHash(source) });
    }
    return encoded.get(name)!;
  };

  let created = 0;
  let skipped = 0;
  for (const seed of DEMO_LISTINGS) {
    validate(seed);
    const slug = listingSlug(seed.title, seed.key);
    const [existing] = await db.select({ id: schema.listings.id }).from(schema.listings).where(eq(schema.listings.slug, slug));
    if (existing) {
      skipped++;
      continue;
    }
    const sellerId = sellers.get(seed.seller);
    const zone = zoneId.get(seed.zone);
    if (!sellerId || !zone) throw new Error(`Vendeur ou zone introuvable pour ${seed.key}.`);

    const location = shift(DEMO_PLACES[seed.zone]!, seed.shift);
    const status = seed.status ?? "published";
    const now = Date.now();
    const published = new Date(now - seed.daysAgo * DAY_MS);
    const isPublished = ["published", "under_offer", "closed"].includes(status);

    const propertyId = randomUUID();
    await db.insert(schema.properties).values({
      id: propertyId,
      sellerId,
      typeCode: seed.typeCode,
      zoneId: zone,
      location,
      publicLocation: blurLocation(location, radius, seededRandom(seed.key)),
      landmark: seed.landmark,
      surfaceM2: seed.surfaceM2 ?? null,
      landSurfaceM2: seed.landSurfaceM2 ?? null,
      bedrooms: seed.bedrooms ?? null,
      bathrooms: seed.bathrooms ?? null,
      floor: seed.floor ?? null,
      yearBuilt: seed.yearBuilt ?? null,
      condition: seed.condition ?? null,
      isFurnished: seed.isFurnished ?? null,
    });
    if (seed.amenities.length) {
      await db.insert(schema.propertyAmenities).values(seed.amenities.map((amenityCode) => ({ propertyId, amenityCode })));
    }
    await db.insert(schema.listings).values({
      propertyId,
      sellerId,
      transaction: seed.transaction,
      title: seed.title,
      description: seed.description,
      priceXof: seed.priceXof,
      rentPeriod: seed.transaction === "rent" ? (seed.rentPeriod ?? "month") : null,
      advanceMonths: seed.advanceMonths ?? null,
      depositMonths: seed.depositMonths ?? null,
      agencyFeeXof: seed.agencyFeeXof ?? null,
      negotiable: seed.negotiable ?? false,
      status,
      slug,
      refusalReason: seed.refusalReason ?? null,
      publishedAt: isPublished ? published : null,
      confirmedAt: isPublished ? published : null,
      expiresAt: isPublished ? new Date(published.getTime() + LIFETIME_DAYS * DAY_MS) : null,
      // Une annonce louée reste visible 7 jours : on la marque louée il y a 2 jours.
      statusChangedAt: status === "closed" ? new Date(now - 2 * DAY_MS) : published,
      reviewFlags: status === "pending" ? ["first_listing"] : [],
      viewCount: seed.views ?? 0,
      createdAt: published,
    });

    if (seed.propertyVerified) {
      // Justificatif fictif : un PDF d'une ligne dans l'espace privé, déjà accepté.
      const key = `proofs/${propertyId}/${randomUUID()}.pdf`;
      await storage.putPrivate(key, Buffer.from(["%PDF-1.4", "% Justificatif fictif de démonstration Immobile", "%%EOF", ""].join("\n")));
      await db.insert(schema.ownershipProofs).values({
        propertyId,
        docType: "land_title",
        storageKey: key,
        status: "approved",
        verifiedBy: sellers.get("moderateur") ?? null,
        verifiedAt: published,
      });
    }

    for (const [position, name] of seed.photos.entries()) {
      const { variants, phash } = await photo(name);
      const mediaId = randomUUID();
      const keys: Record<string, string> = {};
      for (const [width, data] of variants) {
        const key = `listings/${propertyId}/${mediaId}-${width}.webp`;
        await storage.putPublic(key, data);
        keys[String(width)] = key;
      }
      await db.insert(schema.media).values({
        id: mediaId,
        propertyId,
        kind: "photo",
        storageKey: keys["1600"]!,
        variants: keys,
        phash,
        position,
      });
    }
    created++;
  }
  return { created, skipped };
}

/**
 * Données de démonstration (développement uniquement) : comptes fictifs, annonces publiées,
 * en attente, refusées, sous offre ou louées, avec photos. Idempotent ; `--reset` supprime tout.
 */
async function main() {
  const env = loadEnv();
  if (env.NODE_ENV === "production") {
    throw new Error("Les données de démonstration ne doivent jamais être chargées en production.");
  }
  const pool = new Pool({ connectionString: env.DATABASE_URL, max: 2 });
  const db = drizzle(pool, { schema });
  const storage = new StorageService(env);
  try {
    if (process.argv.includes("--reset")) {
      await reset(db, storage);
      return;
    }
    const [radiusSetting] = await db
      .select({ value: schema.settings.value })
      .from(schema.settings)
      .where(and(eq(schema.settings.key, "location.publicBlurRadiusMeters")));
    const radius = typeof radiusSetting?.value === "number" ? radiusSetting.value : 300;

    const sellers = await seedAccounts(db);
    const { created, skipped } = await seedListings(db, storage, sellers, radius);
    console.log(`Démonstration prête : ${DEMO_ACCOUNTS.length} comptes, ${created} annonces créées, ${skipped} déjà présentes.`);
    console.log(`\nComptes (mot de passe commun : ${DEMO_PASSWORD})`);
    for (const account of DEMO_ACCOUNTS) {
      const role = account.roles.filter((r) => r !== "client").join(", ") || "client";
      console.log(`  ${emailOf(account.key).padEnd(34)} ${account.displayName.padEnd(20)} ${role}`);
    }
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
