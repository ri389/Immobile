import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import type { ListingCard, ListingDetail, SellerListing } from "@immobile/shared";
import { and, eq, inArray, sql } from "drizzle-orm";
import sharp from "sharp";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { AppModule } from "../src/app.module";
import { ACCESS_COOKIE } from "../src/auth/cookies";
import { hashPassword } from "../src/auth/password";
import { loadEnv } from "../src/config/env";
import { DATABASE, type Database } from "../src/database/database.module";
import * as schema from "../src/database/schema";
import { LifecycleService } from "../src/listings/lifecycle.service";
import { metersBetween } from "../src/listings/listing-rules";
import { MAIL_TRANSPORT, type MailTransport } from "../src/mail/mail.types";
import { setupApp } from "../src/setup-app";

// Fichiers envoyés pendant les tests : dossier temporaire, supprimé à la fin.
const storageDir = mkdtempSync(join(tmpdir(), "immobile-storage-"));
process.env.STORAGE_DIR = storageDir;

const PASSWORD = "un mot de passe long";
/** Modérateur persistant : le journal d'audit (append-only) garde une référence vers lui. */
const MODERATOR_EMAIL = "e2e-moderateur@exemple.bj";
const FIDJROSSE = { lat: 6.3528, lng: 2.3753 };

/** Annonces : de la saisie à l'expiration, en passant par la modération et la recherche publique. */
describe("Annonces (e2e)", () => {
  let app: INestApplication;
  let db: Database;
  let passwordHash: string;
  let fidjrosseId: string;
  let moderator: string;
  const send = vi.fn<MailTransport["send"]>(async () => ({ messageId: "<test>" }));
  const createdUsers: string[] = [];
  let seed = 1;

  const api = () => request(app.getHttpServer());
  const mailsTagged = (tag: string) => send.mock.calls.map((call) => call[0]).filter((mail) => mail.tags?.includes(tag));

  async function login(email: string) {
    const response = await api().post("/api/v1/auth/login").send({ email, password: PASSWORD }).expect(200);
    const line = (response.headers["set-cookie"] as unknown as string[]).find((c) => c.startsWith(`${ACCESS_COOKIE}=`))!;
    return line.split(";")[0]!;
  }

  async function createUser(roleIds: number[] = [1], email = `annonces-${crypto.randomUUID()}@exemple.bj`) {
    const [user] = await db
      .insert(schema.users)
      .values({ email, passwordHash, status: "active", emailVerifiedAt: new Date() })
      .returning();
    createdUsers.push(user!.id);
    await db.insert(schema.profiles).values({ userId: user!.id, displayName: "Vendeur test" });
    await db.insert(schema.userRoles).values(roleIds.map((roleId) => ({ userId: user!.id, roleId })));
    return { ...user!, cookie: await login(email) };
  }

  async function createSeller() {
    const user = await createUser();
    await api().post("/api/v1/seller/activate").set("Cookie", user.cookie).send({}).expect(201);
    return user;
  }

  /** Image unique (bruit aléatoire agrandi) : chaque graine donne une empreinte différente. */
  async function image(value = seed++) {
    const raw = Buffer.alloc(16 * 16 * 3);
    let state = value * 7919;
    for (let i = 0; i < raw.length; i++) {
      state = (state * 1103515245 + 12345) & 0x7fffffff;
      raw[i] = state % 256;
    }
    return sharp(raw, { raw: { width: 16, height: 16, channels: 3 } })
      .resize(1200, 900, { kernel: "nearest" })
      .jpeg()
      .toBuffer();
  }

  const complete = (offset = 0) => ({
    zoneId: fidjrosseId,
    location: { lat: FIDJROSSE.lat + offset, lng: FIDJROSSE.lng + offset },
    landmark: "À 200 m de la pharmacie de Fidjrossè, 2e rue à gauche",
    surfaceM2: 85 + offset * 1000,
    bedrooms: 3,
    bathrooms: 2,
    title: "Appartement trois chambres lumineux à Fidjrossè",
    description: "Bel appartement de trois chambres, salon spacieux, cuisine équipée, proche de la plage et des commerces.",
    priceXof: 150_000,
    advanceMonths: 3,
    depositMonths: 2,
    amenities: ["water_soneb", "electricity_sbee"],
  });

  /** Brouillon complet avec 3 photos, prêt à être soumis. */
  async function readyListing(seller: { cookie: string }, offset = 0, photos?: Buffer[]) {
    const created = await api()
      .post("/api/v1/seller/listings")
      .set("Cookie", seller.cookie)
      .send({ transaction: "rent", typeCode: "apartment" })
      .expect(201);
    const id = (created.body as SellerListing).id;
    await api().patch(`/api/v1/seller/listings/${id}`).set("Cookie", seller.cookie).send(complete(offset)).expect(200);
    for (const photo of photos ?? [await image(), await image(), await image()]) {
      await api().post(`/api/v1/seller/listings/${id}/photos`).set("Cookie", seller.cookie).attach("file", photo, "photo.jpg").expect(201);
    }
    return id;
  }

  async function publish(seller: { cookie: string }, offset = 0) {
    const id = await readyListing(seller, offset);
    await api().post(`/api/v1/seller/listings/${id}/submit`).set("Cookie", seller.cookie).expect(200);
    await api().post(`/api/v1/moderation/listings/${id}/approve`).set("Cookie", moderator).expect(200);
    return id;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MAIL_TRANSPORT)
      .useValue({ send })
      .compile();
    app = moduleRef.createNestApplication();
    setupApp(app, loadEnv());
    await app.init();
    db = app.get(DATABASE);
    passwordHash = await hashPassword(PASSWORD);
    const [zone] = await db.select({ id: schema.zones.id }).from(schema.zones).where(eq(schema.zones.slug, "fidjrosse"));
    fidjrosseId = zone!.id;

    const [existing] = await db.select().from(schema.users).where(eq(schema.users.email, MODERATOR_EMAIL));
    if (!existing) {
      const [user] = await db
        .insert(schema.users)
        .values({ email: MODERATOR_EMAIL, passwordHash, status: "active", emailVerifiedAt: new Date() })
        .returning();
      await db.insert(schema.profiles).values({ userId: user!.id, displayName: "Modération" });
      await db.insert(schema.userRoles).values([{ userId: user!.id, roleId: 3 }]);
    } else {
      await db.update(schema.users).set({ passwordHash, failedLoginCount: 0, lockedUntil: null }).where(eq(schema.users.id, existing.id));
    }
    moderator = await login(MODERATOR_EMAIL);
  });

  beforeEach(() => send.mockClear());

  afterAll(async () => {
    if (db && createdUsers.length) {
      const props = (
        await db.select({ id: schema.properties.id }).from(schema.properties).where(inArray(schema.properties.sellerId, createdUsers))
      ).map((p) => p.id);
      const listingIds = (
        await db.select({ id: schema.listings.id }).from(schema.listings).where(inArray(schema.listings.sellerId, createdUsers))
      ).map((l) => l.id);
      if (listingIds.length) {
        const visits = await db.select({ id: schema.visitRequests.id }).from(schema.visitRequests).where(inArray(schema.visitRequests.listingId, listingIds));
        if (visits.length) {
          const visitIds = visits.map((visit) => visit.id);
          await db.update(schema.visitRequests).set({ acceptedSlotId: null }).where(inArray(schema.visitRequests.id, visitIds));
          await db.delete(schema.visitSlots).where(inArray(schema.visitSlots.requestId, visitIds));
          await db.delete(schema.visitRequests).where(inArray(schema.visitRequests.id, visitIds));
        }
        await db.delete(schema.favorites).where(inArray(schema.favorites.listingId, listingIds));
        await db.delete(schema.listingEvents).where(inArray(schema.listingEvents.listingId, listingIds));
        await db.delete(schema.listingVersions).where(inArray(schema.listingVersions.listingId, listingIds));
        await db.delete(schema.listings).where(inArray(schema.listings.id, listingIds));
      }
      if (props.length) {
        await db.delete(schema.media).where(inArray(schema.media.propertyId, props));
        await db.delete(schema.propertyAmenities).where(inArray(schema.propertyAmenities.propertyId, props));
        await db.delete(schema.ownershipProofs).where(inArray(schema.ownershipProofs.propertyId, props));
        await db.delete(schema.properties).where(inArray(schema.properties.id, props));
      }
      for (const table of [schema.sellerProfiles, schema.sessions, schema.userRoles, schema.profiles]) {
        await db.delete(table).where(inArray(table.userId, createdUsers));
      }
      await db.delete(schema.users).where(inArray(schema.users.id, createdUsers));
    }
    await app?.close();
    rmSync(storageDir, { recursive: true, force: true });
  });

  it("publie les listes de référence", async () => {
    const types = await api().get("/api/v1/property-types").expect(200);
    expect(types.body).toEqual(expect.arrayContaining([expect.objectContaining({ code: "apartment", category: "residential" })]));
    const amenities = await api().get("/api/v1/amenities").expect(200);
    expect(amenities.body.map((a: { code: string }) => a.code)).toContain("water_soneb");
  });

  it("exige le mode vendeur pour publier", async () => {
    const user = await createUser();
    const refused = await api()
      .post("/api/v1/seller/listings")
      .set("Cookie", user.cookie)
      .send({ transaction: "rent", typeCode: "apartment" })
      .expect(403);
    expect(refused.body.code).toBe("seller_mode_required");

    await api().post("/api/v1/seller/activate").set("Cookie", user.cookie).send({}).expect(201);
    const profile = await api().get("/api/v1/seller/profile").set("Cookie", user.cookie).expect(200);
    expect(profile.body).toMatchObject({ verificationLevel: 0, activeListings: 0, maxActiveListings: 2 });
  });

  it("ferme l'espace vendeur à l'équipe de modération", async () => {
    const activate = await api().post("/api/v1/seller/activate").set("Cookie", moderator).send({}).expect(403);
    expect(activate.body.code).toBe("staff_cannot_sell");
    const create = await api().post("/api/v1/seller/listings").set("Cookie", moderator).send({ transaction: "rent", typeCode: "apartment" }).expect(403);
    expect(create.body.code).toBe("staff_cannot_sell");
  });

  it("parcours complet : brouillon, photos, contrôles, modération puis publication", async () => {
    const seller = await createSeller();
    const created = await api()
      .post("/api/v1/seller/listings")
      .set("Cookie", seller.cookie)
      .send({ transaction: "rent", typeCode: "apartment" })
      .expect(201);
    const id = created.body.id as string;
    expect(created.body).toMatchObject({ status: "draft", rentPeriod: "month" });
    expect(created.body.missing).toEqual(expect.arrayContaining(["zoneId", "location", "title", "photos"]));

    // Soumission incomplète : la liste des champs manquants est renvoyée.
    const incomplete = await api().post(`/api/v1/seller/listings/${id}/submit`).set("Cookie", seller.cookie).expect(422);
    expect(incomplete.body.code).toBe("listing_incomplete");

    await api()
      .patch(`/api/v1/seller/listings/${id}`)
      .set("Cookie", seller.cookie)
      .send({ ...complete(), description: `${complete().description} Appelez le 97 12 34 56.` })
      .expect(200);

    // Photo : ré-encodée en WebP, trois tailles, servie avec l'en-tête permettant l'affichage sur le site.
    const upload = await api()
      .post(`/api/v1/seller/listings/${id}/photos`)
      .set("Cookie", seller.cookie)
      .attach("file", await image(), "maison.jpg")
      .expect(201);
    const urls = upload.body.media[0].urls as Record<string, string>;
    expect(Object.keys(urls).sort()).toEqual(["1600", "320", "800"]);
    const served = await api().get(new URL(urls["800"]!).pathname).expect(200);
    expect(served.headers["content-type"]).toBe("image/webp");
    expect(served.headers["cross-origin-resource-policy"]).toBe("cross-origin");
    expect((await sharp(served.body as Buffer).metadata()).exif).toBeUndefined();
    for (let i = 0; i < 2; i++) {
      await api().post(`/api/v1/seller/listings/${id}/photos`).set("Cookie", seller.cookie).attach("file", await image(), "p.jpg").expect(201);
    }

    // RG-ANN-05 : le numéro dans la description bloque la soumission.
    const contact = await api().post(`/api/v1/seller/listings/${id}/submit`).set("Cookie", seller.cookie).expect(400);
    expect(contact.body).toMatchObject({ code: "contact_details_forbidden", found: ["phone"] });
    await api().patch(`/api/v1/seller/listings/${id}`).set("Cookie", seller.cookie).send({ description: complete().description }).expect(200);

    const submitted = await api().post(`/api/v1/seller/listings/${id}/submit`).set("Cookie", seller.cookie).expect(200);
    expect(submitted.body.status).toBe("pending");
    expect(submitted.body.slug).toMatch(/^appartement-trois-chambres-lumineux-a-fidjrosse-/);
    const slug = submitted.body.slug as string;

    // En attente : invisible pour le public, visible par le vendeur (RG-CON-04).
    await api().get(`/api/v1/listings/${slug}`).expect(404);
    await api().get(`/api/v1/listings/${slug}`).set("Cookie", seller.cookie).expect(200);

    const queued = await api().get(`/api/v1/moderation/listings/${id}`).set("Cookie", moderator).expect(200);
    expect(queued.body.flags).toContain("first_listing");
    expect(queued.body.location).toEqual(complete().location);

    await api().post(`/api/v1/moderation/listings/${id}/approve`).set("Cookie", moderator).expect(200);
    expect(mailsTagged("listing-approved")).toHaveLength(1);

    const detail = (await api().get(`/api/v1/listings/${slug}`).expect(200)).body as ListingDetail & { location?: unknown };
    expect(detail).toMatchObject({ status: "published", available: true, priceXof: 150_000, photoCount: 3 });
    expect(detail.location).toBeUndefined();
    expect(detail.zonePath.map((z) => z.slug)).toEqual(["littoral", "cotonou", "fidjrosse"]);
    expect(detail.amenities).toEqual(["water_soneb", "electricity_sbee"]);
    // RG-CON-02 : le centre public n'est pas la position exacte, mais elle reste dans le cercle.
    const offset = metersBetween(detail.area.center, complete().location);
    expect(offset).toBeGreaterThan(30);
    expect(offset).toBeLessThanOrEqual(detail.area.radiusMeters);

    const versions = await db.select().from(schema.listingVersions).where(eq(schema.listingVersions.listingId, id));
    expect(versions.length).toBeGreaterThanOrEqual(1);
  });

  it("recherche avec filtres, zone, carte et proximité, sans jamais exposer la position exacte", async () => {
    const seller = await createSeller();
    const id = await publish(seller, 0.002);
    const find = async (query: string) =>
      ((await api().get(`/api/v1/listings?${query}`).expect(200)).body.items as ListingCard[]).map((item) => item.id);

    expect(await find("zone=cotonou&transaction=rent")).toContain(id);
    expect(await find("zone=parakou")).not.toContain(id);
    expect(await find("zone=zone-inconnue")).toEqual([]);
    // Le nom tapé dans la barre de recherche retrouve la zone (accents, majuscules, espaces).
    expect(await find(`zone=${encodeURIComponent("Fidjrossè")}`)).toContain(id);
    expect(await find(`zone=${encodeURIComponent("COTONOU")}`)).toContain(id);
    // Vendeur non vérifié : absent du filtre « vendeurs vérifiés ».
    expect(await find("verified=1&zone=fidjrosse")).not.toContain(id);
    expect(await find("type=apartment,villa&minBedrooms=3&amenities=water_soneb")).toContain(id);
    expect(await find("type=villa")).not.toContain(id);
    expect(await find("maxPrice=100000")).not.toContain(id);
    expect(await find("minPrice=100000&maxPrice=200000&maxAdvanceMonths=3")).toContain(id);
    expect(await find("amenities=water_soneb,generator")).not.toContain(id);
    expect(await find("bbox=2.30,6.30,2.45,6.40")).toContain(id);
    expect(await find("bbox=2.50,6.30,2.60,6.40")).not.toContain(id);

    const near = await api().get(`/api/v1/listings?lat=${FIDJROSSE.lat}&lng=${FIDJROSSE.lng}&radiusKm=3&sort=distance`).expect(200);
    const mine = (near.body.items as ListingCard[]).find((item) => item.id === id)!;
    expect(mine.distanceMeters).toBeGreaterThan(0);

    const map = await api().get("/api/v1/listings/map?zone=cotonou").expect(200);
    const point = (map.body as { id: string; lat: number; lng: number }[]).find((p) => p.id === id)!;
    expect(point.lat).not.toBe(FIDJROSSE.lat + 0.002);

    const invalid = await api().get("/api/v1/listings?minPrice=500&maxPrice=100").expect(400);
    expect(invalid.body.issues[0].path).toBe("minPrice");
  });

  it("plafonne les annonces actives d'un vendeur non vérifié (RG-ANN-06)", async () => {
    const seller = await createSeller();
    await publish(seller, 0.01);
    const second = await readyListing(seller, 0.02);
    await api().post(`/api/v1/seller/listings/${second}/submit`).set("Cookie", seller.cookie).expect(200);
    const third = await readyListing(seller, 0.03);
    const refused = await api().post(`/api/v1/seller/listings/${third}/submit`).set("Cookie", seller.cookie).expect(409);
    expect(refused.body).toMatchObject({ code: "listing_limit_reached", limit: 2 });
    // Plusieurs publications avec envoi de photos : plus lent que la limite par défaut (5 s).
  }, 20_000);

  it("publie directement l'annonce suivante d'un vendeur vérifié (RG-ANN-01)", async () => {
    const seller = await createSeller();
    await db.update(schema.sellerProfiles).set({ verificationLevel: 1 }).where(eq(schema.sellerProfiles.userId, seller.id));
    await publish(seller, 0.04);
    const next = await readyListing(seller, 0.05);
    const submitted = await api().post(`/api/v1/seller/listings/${next}/submit`).set("Cookie", seller.cookie).expect(200);
    expect(submitted.body.status).toBe("published");
  });

  it("renvoie en modération une modification critique, pas une modification mineure (RG-ANN-02)", async () => {
    const seller = await createSeller();
    const id = await publish(seller, 0.06);
    const minor = await api()
      .patch(`/api/v1/seller/listings/${id}`)
      .set("Cookie", seller.cookie)
      .send({ description: `${complete().description} Disponible tout de suite.`, priceXof: 160_000 })
      .expect(200);
    expect(minor.body.status).toBe("published");

    const critical = await api().patch(`/api/v1/seller/listings/${id}`).set("Cookie", seller.cookie).send({ priceXof: 250_000 }).expect(200);
    expect(critical.body.status).toBe("pending");
    const queued = await api().get(`/api/v1/moderation/listings/${id}`).set("Cookie", moderator).expect(200);
    expect(queued.body.flags).toContain("critical_change");
  });

  it("garde au moins 3 photos sur une annonce soumise ou en ligne", async () => {
    const seller = await createSeller();
    const id = await publish(seller, 0.11);
    const listing = await api().get(`/api/v1/seller/listings/${id}`).set("Cookie", seller.cookie).expect(200);
    const photo = (listing.body.media as { id: string; kind: string }[]).find((item) => item.kind === "photo")!;
    const refused = await api().delete(`/api/v1/seller/listings/${id}/media/${photo.id}`).set("Cookie", seller.cookie).expect(409);
    expect(refused.body).toMatchObject({ code: "min_photos_required", min: 3 });

    // Avec une photo de plus, le retrait redevient possible.
    await api().post(`/api/v1/seller/listings/${id}/photos`).set("Cookie", seller.cookie).attach("file", await image(), "p.jpg").expect(201);
    const kept = await api().delete(`/api/v1/seller/listings/${id}/media/${photo.id}`).set("Cookie", seller.cookie).expect(200);
    expect((kept.body as { kind: string }[]).filter((item) => item.kind === "photo")).toHaveLength(3);
  });

  it("suppression par la modération : motif envoyé, annonce retirée partout", async () => {
    const seller = await createSeller();
    const id = await publish(seller, 0.12);
    const listing = await api().get(`/api/v1/seller/listings/${id}`).set("Cookie", seller.cookie).expect(200);
    send.mockClear();
    await api()
      .post(`/api/v1/moderation/listings/${id}/delete`)
      .set("Cookie", moderator)
      .send({ reason: "Bien inexistant : annonce frauduleuse." })
      .expect(200);
    const [mail] = mailsTagged("listing-removed");
    expect(mail?.subject).toBe("Votre annonce a été supprimée");
    expect(mail?.text).toContain("Bien inexistant : annonce frauduleuse.");
    // La page publique indique que l'annonce n'existe plus (410), comme pour une annonce retirée.
    await api().get(`/api/v1/listings/${listing.body.slug}`).expect(410);
    await api().get(`/api/v1/moderation/listings/${id}`).set("Cookie", moderator).expect(404);
    await api().get(`/api/v1/seller/listings/${id}`).set("Cookie", seller.cookie).expect(404);
    const [entry] = await db.select().from(schema.auditLogs).where(and(eq(schema.auditLogs.entityId, id), eq(schema.auditLogs.action, "listing.delete")));
    expect(entry).toBeDefined();
  });

  it("statistiques de modération : décisions par jour, jours vides compris", async () => {
    const before = await api().get("/api/v1/moderation/stats?days=7").set("Cookie", moderator).expect(200);
    expect(before.body.days).toHaveLength(7);
    const seller = await createSeller();
    await publish(seller, 0.13);
    const after = await api().get("/api/v1/moderation/stats?days=7").set("Cookie", moderator).expect(200);
    expect(after.body.totals.approved).toBe(before.body.totals.approved + 1);
    expect(after.body.days.at(-1).approved).toBe(before.body.days.at(-1).approved + 1);
    await api().get("/api/v1/moderation/stats?days=9").set("Cookie", moderator).expect(400);
    await api().get("/api/v1/moderation/stats").set("Cookie", seller.cookie).expect(403);
  });

  describe("contact", () => {
    it("enregistre le message, l'envoie à l'équipe avec réponse directe et accuse réception", async () => {
      const email = `contact-${crypto.randomUUID()}@exemple.bj`;
      send.mockClear();
      await api().post("/api/v1/contact").send({ name: "Afi", email, topic: "general", message: "trop court" }).expect(400);
      await api()
        .post("/api/v1/contact")
        .send({ name: "Afi K.", email, topic: "seller", message: "Bonjour, comment publier une annonce de terrain ?", locale: "fr" })
        .expect(202, { received: true });
      const rows = await db.select().from(schema.contactMessages).where(eq(schema.contactMessages.email, email));
      expect(rows).toHaveLength(1);
      const team = mailsTagged("contact")[0];
      expect(team?.subject).toContain("Publier ou gérer une annonce");
      expect(send.mock.calls.find(([message]) => message.tags?.includes("contact"))?.[0].replyTo).toEqual({ email, name: "Afi K." });
      expect(mailsTagged("contact-ack")).toHaveLength(1);

      // Champ piège rempli : réponse identique, rien d'enregistré.
      await api()
        .post("/api/v1/contact")
        .send({ name: "Robot", email, topic: "other", message: "Message automatique de plus de vingt caractères.", website: "http://spam" })
        .expect(202);
      expect(await db.select().from(schema.contactMessages).where(eq(schema.contactMessages.email, email))).toHaveLength(1);
      await db.delete(schema.contactMessages).where(eq(schema.contactMessages.email, email));
    });
  });

  describe("favoris (M8)", () => {
    it("enregistre, liste et retire une annonce, sans doublon ni sa propre annonce", async () => {
      const seller = await createSeller();
      const id = await publish(seller, 0.16);
      const client = await createUser();
      await api().put(`/api/v1/favorites/${id}`).set("Cookie", client.cookie).expect(200, { saved: true });
      await api().put(`/api/v1/favorites/${id}`).set("Cookie", client.cookie).expect(200, { saved: true });
      const ids = await api().get("/api/v1/favorites/ids").set("Cookie", client.cookie).expect(200);
      expect(ids.body).toEqual([id]);
      const list = await api().get("/api/v1/favorites").set("Cookie", client.cookie).expect(200);
      expect((list.body as ListingCard[]).map((card) => card.id)).toEqual([id]);
      const events = await db
        .select()
        .from(schema.listingEvents)
        .where(and(eq(schema.listingEvents.listingId, id), eq(schema.listingEvents.kind, "favorite")));
      expect(events).toHaveLength(1);

      await api().put(`/api/v1/favorites/${id}`).set("Cookie", seller.cookie).expect(422);
      await api().put(`/api/v1/favorites/${crypto.randomUUID()}`).set("Cookie", client.cookie).expect(404);
      await api().put(`/api/v1/favorites/${id}`).expect(401);

      await api().delete(`/api/v1/favorites/${id}`).set("Cookie", client.cookie).expect(200, { saved: false });
      const after = await api().get("/api/v1/favorites/ids").set("Cookie", client.cookie).expect(200);
      expect(after.body).toEqual([]);
    }, 20_000);
  });

  describe("demandes de visite (M10)", () => {
    const inDays = (days: number, hour = 10) => {
      const date = new Date(Date.now() + days * 86_400_000);
      date.setUTCHours(hour, 0, 0, 0);
      return date.toISOString();
    };

    it("l'annulation exige un motif de la liste, adapté au rôle, et le transmet à l'autre partie", async () => {
      const seller = await createSeller();
      const id = await publish(seller, 0.18);
      const client = await createUser();
      const created = await api().post(`/api/v1/listings/${id}/visits`).set("Cookie", client.cookie).send({ slots: [inDays(2)] }).expect(201);
      const cancel = (cookie: string, body: object) => api().post(`/api/v1/visits/${created.body.id}/cancel`).set("Cookie", cookie).send(body);

      await cancel(client.cookie, {}).expect(400);
      await cancel(client.cookie, { reason: "other" }).expect(400);
      await cancel(client.cookie, { reason: "no_longer_available" }).expect(422);

      send.mockClear();
      const done = await cancel(client.cookie, { reason: "found_elsewhere", note: "Merci quand même." }).expect(200);
      expect(done.body).toMatchObject({ status: "cancelled", cancellation: { by: "client", reason: "found_elsewhere", note: "Merci quand même." } });
      const [mail] = mailsTagged("visit-cancelled");
      expect(mail?.text).toContain("J’ai trouvé un autre bien");
      expect(mail?.text).toContain("Merci quand même.");
      const received = await api().get("/api/v1/seller/visits").set("Cookie", seller.cookie).expect(200);
      expect(received.body[0].cancellation).toMatchObject({ by: "client", reason: "found_elsewhere" });
    }, 20_000);

    it("le vendeur reçoit la demande, accepte en un clic, le client voit l'adresse", async () => {
      const seller = await createSeller();
      const id = await publish(seller, 0.14);
      const client = await createUser();
      send.mockClear();
      const created = await api()
        .post(`/api/v1/listings/${id}/visits`)
        .set("Cookie", client.cookie)
        .send({ slots: [inDays(2), inDays(3, 15)], message: "Je suis disponible en matinée.", sharePhone: false })
        .expect(201);
      expect(created.body).toMatchObject({ status: "requested", role: "client", address: null });
      const [mail] = mailsTagged("visit-requested");
      expect(mail?.text).toContain("Je suis disponible en matinée.");
      expect(mail?.text).toContain(`visite=${created.body.id}`);

      const summary = await api().get("/api/v1/visits/summary").set("Cookie", seller.cookie).expect(200);
      expect(summary.body.sellerPending).toBe(1);
      const received = await api().get("/api/v1/seller/visits").set("Cookie", seller.cookie).expect(200);
      expect(received.body[0]).toMatchObject({ id: created.body.id, role: "seller", status: "requested" });

      // Une seule demande active par annonce et par client.
      await api().post(`/api/v1/listings/${id}/visits`).set("Cookie", client.cookie).send({ slots: [inDays(4)] }).expect(409);

      const slotId = created.body.slots[0].id;
      await api().post(`/api/v1/visits/${created.body.id}/accept`).set("Cookie", seller.cookie).send({ slotId }).expect(200);
      expect(mailsTagged("visit-accepted")).toHaveLength(1);
      const mine = await api().get("/api/v1/visits").set("Cookie", client.cookie).expect(200);
      expect(mine.body[0]).toMatchObject({ status: "accepted", acceptedSlotId: slotId });
      expect(mine.body[0].address.landmark.length).toBeGreaterThan(0);

      // RG-VIS-04 : un second client au même créneau demande une confirmation explicite.
      const other = await createUser();
      const second = await api().post(`/api/v1/listings/${id}/visits`).set("Cookie", other.cookie).send({ slots: [inDays(2)] }).expect(201);
      const clash = await api().post(`/api/v1/visits/${second.body.id}/accept`).set("Cookie", seller.cookie).send({ slotId: second.body.slots[0].id }).expect(409);
      expect(clash.body.code).toBe("slot_conflict");
      await api().post(`/api/v1/visits/${second.body.id}/accept`).set("Cookie", seller.cookie).send({ slotId: second.body.slots[0].id, force: true }).expect(200);
    }, 20_000);

    it("le vendeur propose d'autres créneaux, le client en choisit un ; refus et règles", async () => {
      const seller = await createSeller();
      const id = await publish(seller, 0.15);
      const client = await createUser();
      await api().post(`/api/v1/listings/${id}/visits`).set("Cookie", seller.cookie).send({ slots: [inDays(2)] }).expect(409);
      await api().post(`/api/v1/listings/${id}/visits`).set("Cookie", client.cookie).send({ slots: [new Date(Date.now() + 3_600_000).toISOString()] }).expect(400);

      const created = await api().post(`/api/v1/listings/${id}/visits`).set("Cookie", client.cookie).send({ slots: [inDays(2)] }).expect(201);
      send.mockClear();
      const proposed = await api().post(`/api/v1/visits/${created.body.id}/propose`).set("Cookie", seller.cookie).send({ slots: [inDays(5), inDays(6)] }).expect(200);
      expect(proposed.body.status).toBe("reschedule_proposed");
      expect(mailsTagged("visit-rescheduled")).toHaveLength(1);
      const toAnswer = await api().get("/api/v1/visits/summary").set("Cookie", client.cookie).expect(200);
      expect(toAnswer.body.clientToAnswer).toBe(1);

      const sellerSlot = proposed.body.slots.find((slot: { proposedBy: string }) => slot.proposedBy === "seller");
      await api().post(`/api/v1/visits/${created.body.id}/accept`).set("Cookie", client.cookie).send({ slotId: sellerSlot.id }).expect(200);
      expect(mailsTagged("visit-confirmed")).toHaveLength(1);

      const another = await createUser();
      const refusedRequest = await api().post(`/api/v1/listings/${id}/visits`).set("Cookie", another.cookie).send({ slots: [inDays(8)] }).expect(201);
      await api().post(`/api/v1/visits/${refusedRequest.body.id}/refuse`).set("Cookie", seller.cookie).send({ reason: "Le bien vient d'être loué." }).expect(200);
      const [refusal] = mailsTagged("visit-refused");
      expect(refusal?.text).toContain("Le bien vient d'être loué.");
    }, 20_000);
  });

  it("refus avec motif, correction puis nouvelle soumission", async () => {
    const seller = await createSeller();
    const id = await readyListing(seller, 0.07);
    await api().post(`/api/v1/seller/listings/${id}/submit`).set("Cookie", seller.cookie).expect(200);
    await api()
      .post(`/api/v1/moderation/listings/${id}/reject`)
      .set("Cookie", moderator)
      .send({ reason: "Les photos ne montrent pas l'intérieur du bien." })
      .expect(200);
    const mail = mailsTagged("listing-refused")[0]!;
    expect(mail.text).toContain("Les photos ne montrent pas l'intérieur du bien.");

    const refused = await api().get(`/api/v1/seller/listings/${id}`).set("Cookie", seller.cookie).expect(200);
    expect(refused.body).toMatchObject({ status: "refused", refusalReason: "Les photos ne montrent pas l'intérieur du bien." });
    const edited = await api().patch(`/api/v1/seller/listings/${id}`).set("Cookie", seller.cookie).send({ bedrooms: 4 }).expect(200);
    expect(edited.body.status).toBe("draft");
    await api().post(`/api/v1/seller/listings/${id}/submit`).set("Cookie", seller.cookie).expect(200);
  });

  it("cycle de vie vendeur : sous offre, louée (visible 7 jours), archivée puis republiée", async () => {
    const seller = await createSeller();
    const id = await publish(seller, 0.08);
    const act = (action: string, expected = 200) =>
      api().post(`/api/v1/seller/listings/${id}/${action}`).set("Cookie", seller.cookie).expect(expected);

    expect((await act("under-offer")).body.status).toBe("under_offer");
    expect((await act("available")).body.status).toBe("published");
    expect((await act("resume", 409)).body.code).toBe("invalid_transition");
    expect((await act("close")).body.status).toBe("closed");

    const search = await api().get("/api/v1/listings?zone=fidjrosse&pageSize=50").expect(200);
    expect((search.body.items as ListingCard[]).find((item) => item.id === id)?.status).toBe("closed");

    expect((await act("archive")).body.status).toBe("archived");
    const slug = (await api().get(`/api/v1/seller/listings/${id}`).set("Cookie", seller.cookie)).body.slug;
    const archived = await api().get(`/api/v1/listings/${slug}`).expect(200);
    expect(archived.body.available).toBe(false);

    const relisted = await api().post(`/api/v1/seller/listings/${id}/relist`).set("Cookie", seller.cookie).expect(201);
    expect(relisted.body).toMatchObject({ status: "draft", title: complete().title, priceXof: 160_000 - 10_000, photoCount: 3 });
  });

  it("suspension par la modération : le vendeur ne peut pas la lever", async () => {
    const seller = await createSeller();
    const id = await publish(seller, 0.09);
    send.mockClear();
    await api().post(`/api/v1/moderation/listings/${id}/suspend`).set("Cookie", moderator).send({ reason: "Litige foncier signalé." }).expect(200);
    const [mail] = mailsTagged("listing-suspended");
    expect(mail?.subject).toBe("Votre annonce a été suspendue");
    expect(mail?.text).toContain("Litige foncier signalé.");
    expect(mail?.text).toContain("/vendeur/annonces/nouvelle");
    const blocked = await api().post(`/api/v1/seller/listings/${id}/resume`).set("Cookie", seller.cookie).expect(403);
    expect(blocked.body.code).toBe("suspended_by_moderation");
    const back = await api().post(`/api/v1/moderation/listings/${id}/reinstate`).set("Cookie", moderator).expect(200);
    expect(back.body.status).toBe("published");

    const audit = await db.select().from(schema.auditLogs).where(eq(schema.auditLogs.entityId, id));
    expect(audit.map((entry) => entry.action)).toEqual(expect.arrayContaining(["listing.approve", "listing.suspend", "listing.reinstate"]));
  });

  it("compte une vue par visiteur et par jour, sans le vendeur ni les robots (RG-CON-03)", async () => {
    const seller = await createSeller();
    const id = await publish(seller, 0.1);
    const browser = "Mozilla/5.0 (Windows NT 10.0) Chrome/131.0 Safari/537.36";
    await api().post(`/api/v1/listings/${id}/views`).set("User-Agent", browser).expect(204);
    await api().post(`/api/v1/listings/${id}/views`).set("User-Agent", browser).expect(204);
    await api().post(`/api/v1/listings/${id}/views`).set("User-Agent", "Googlebot/2.1").expect(204);
    await api().post(`/api/v1/listings/${id}/views`).set("User-Agent", browser).set("Cookie", seller.cookie).expect(204);
    const [row] = await db.select({ views: schema.listings.viewCount }).from(schema.listings).where(eq(schema.listings.id, id));
    expect(row!.views).toBe(1);
  });

  it("rappels avant expiration, lien « Toujours disponible », puis expiration (RG-ANN-03)", async () => {
    const seller = await createSeller();
    const id = await publish(seller, 0.11);
    const lifecycle = app.get(LifecycleService);
    const inDays = (days: number) => new Date(Date.now() + days * 86_400_000);

    await db.update(schema.listings).set({ expiresAt: inDays(2.5) }).where(eq(schema.listings.id, id));
    await lifecycle.runOnce();
    const reminders = mailsTagged("listing-expiry-reminder");
    expect(reminders).toHaveLength(1);
    expect(reminders[0]!.subject).toBe("Votre annonce expire dans 3 jours");
    await lifecycle.runOnce();
    expect(mailsTagged("listing-expiry-reminder")).toHaveLength(1);

    const link = new URL(/https?:\/\/\S+confirm-availability\?token=\S+/.exec(reminders[0]!.text)![0]);
    const confirmed = await api().get(`${link.pathname}${link.search}`).expect(303);
    expect(confirmed.headers.location).toContain("disponibilite=confirmee");
    const [after] = await db.select().from(schema.listings).where(eq(schema.listings.id, id));
    expect(after!.expiresAt!.getTime()).toBeGreaterThan(inDays(59).getTime());
    // Le lien ne sert qu'une fois : la date d'expiration a changé.
    const reused = await api().get(`${link.pathname}${link.search}`).expect(303);
    expect(reused.headers.location).toContain("lien-expire");

    await db.update(schema.listings).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(schema.listings.id, id));
    expect((await lifecycle.runOnce()).expired).toBeGreaterThanOrEqual(1);
    const expired = await api().get(`/api/v1/seller/listings/${id}`).set("Cookie", seller.cookie).expect(200);
    expect(expired.body.status).toBe("expired");
    const renewed = await api().post(`/api/v1/seller/listings/${id}/confirm`).set("Cookie", seller.cookie).expect(200);
    expect(renewed.body.status).toBe("published");
  });

  it("signale à la modération une photo déjà utilisée par un autre vendeur", async () => {
    const shared = await image(424242);
    const first = await createSeller();
    await readyListing(first, 0.12, [shared, await image(), await image()]);
    const thief = await createSeller();
    const id = await readyListing(thief, 0.13, [shared, await image(), await image()]);
    await api().post(`/api/v1/seller/listings/${id}/submit`).set("Cookie", thief.cookie).expect(200);
    const queued = await api().get(`/api/v1/moderation/listings/${id}`).set("Cookie", moderator).expect(200);
    expect(queued.body.flags).toContain("reused_photo");
  });

  it("justificatif privé : lien signé de 5 minutes pour la modération uniquement", async () => {
    const seller = await createSeller();
    const id = await readyListing(seller, 0.14);
    const pdf = Buffer.from("%PDF-1.4\n% justificatif de test\n");
    const proofs = await api()
      .post(`/api/v1/seller/listings/${id}/proofs`)
      .set("Cookie", seller.cookie)
      .field("docType", "land_title")
      .attach("file", pdf, "titre.pdf")
      .expect(201);
    expect(proofs.body).toEqual([expect.objectContaining({ docType: "land_title", status: "pending" })]);
    expect(proofs.body[0].url).toBeUndefined();

    const queued = await api().get(`/api/v1/moderation/listings/${id}`).set("Cookie", moderator).expect(200);
    const url = new URL(queued.body.ownershipProofs[0].url as string);
    const file = await api().get(`${url.pathname}${url.search}`).expect(200);
    expect(file.headers["content-type"]).toBe("application/pdf");
    expect(file.headers["x-robots-tag"]).toContain("noindex");
    await api().get(`${url.pathname}${url.search.replace(/sig=[^&]+/, "sig=faux")}`).expect(403);

    await api().post(`/api/v1/moderation/proofs/${queued.body.ownershipProofs[0].id}/approve`).set("Cookie", moderator).expect(200);
  });

  it("refuse un fichier qui n'est pas une image et protège les annonces des autres", async () => {
    const seller = await createSeller();
    const other = await createSeller();
    const id = await readyListing(seller, 0.15);
    const text = await api()
      .post(`/api/v1/seller/listings/${id}/photos`)
      .set("Cookie", seller.cookie)
      .attach("file", Buffer.from("ceci n'est pas une image"), "photo.jpg")
      .expect(415);
    expect(text.body.code).toBe("invalid_image");

    await api().get(`/api/v1/seller/listings/${id}`).set("Cookie", other.cookie).expect(404);
    await api().patch(`/api/v1/seller/listings/${id}`).set("Cookie", other.cookie).send({ bedrooms: 1 }).expect(404);
    await api().get("/api/v1/moderation/listings").set("Cookie", seller.cookie).expect(403);
    await api().get("/api/v1/moderation/listings").expect(401);
  });

  it("garde la base cohérente : une seule annonce active par bien et par transaction", async () => {
    const seller = await createSeller();
    await db.update(schema.sellerProfiles).set({ verificationLevel: 1 }).where(eq(schema.sellerProfiles.userId, seller.id));
    const id = await publish(seller, 0.16);
    await api().post(`/api/v1/seller/listings/${id}/close`).set("Cookie", seller.cookie).expect(200);
    const draft = (await api().post(`/api/v1/seller/listings/${id}/relist`).set("Cookie", seller.cookie).expect(201)).body.id;
    await api().post(`/api/v1/seller/listings/${draft}/submit`).set("Cookie", seller.cookie).expect(200);
    // L'ancienne annonce louée ne peut plus revenir en ligne tant que la nouvelle est active.
    const [{ active }] = (
      await db.execute<{ active: number }>(
        sql`select count(*)::int as active from listings where property_id = (select property_id from listings where id = ${id}) and status in ('pending','published','suspended','under_offer')`,
      )
    ).rows;
    expect(active).toBe(1);
  });
});
