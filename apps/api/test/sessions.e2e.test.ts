import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { inArray } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { AppModule } from "../src/app.module";
import { ACCESS_COOKIE, REFRESH_COOKIE } from "../src/auth/cookies";
import { hashPassword } from "../src/auth/password";
import { loadEnv } from "../src/config/env";
import { DATABASE, type Database } from "../src/database/database.module";
import * as schema from "../src/database/schema";
import { MAIL_TRANSPORT } from "../src/mail/mail.types";
import { setupApp } from "../src/setup-app";

const PASSWORD = "un mot de passe long";
const PHONE_UA = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36";
const LAPTOP_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36";

/** Appareils connectés : liste, déconnexion d'un appareil et des autres. */
describe("Appareils connectés (e2e)", () => {
  let app: INestApplication;
  let db: Database;
  let passwordHash: string;
  const createdIds: string[] = [];
  const api = () => request(app.getHttpServer());

  function cookie(response: request.Response, name: string) {
    const lines = response.headers["set-cookie"] as unknown as string[] | undefined;
    const line = lines?.find((c) => c.startsWith(`${name}=`));
    return line ? decodeURIComponent(line.slice(name.length + 1).split(";")[0]!) : undefined;
  }

  /** Connecte l'utilisateur depuis un « appareil » et renvoie ses cookies. */
  async function signIn(email: string, userAgent: string) {
    const response = await api()
      .post("/api/v1/auth/login")
      .set("User-Agent", userAgent)
      .send({ email, password: PASSWORD, remember: true })
      .expect(200);
    return {
      access: `${ACCESS_COOKIE}=${cookie(response, ACCESS_COOKIE)}`,
      refresh: `${REFRESH_COOKIE}=${cookie(response, REFRESH_COOKIE)}`,
    };
  }

  async function createUser() {
    const [user] = await db
      .insert(schema.users)
      .values({
        email: `devices-${crypto.randomUUID()}@exemple.bj`,
        passwordHash,
        status: "active",
        emailVerifiedAt: new Date(),
      })
      .returning();
    createdIds.push(user!.id);
    await db.insert(schema.profiles).values({ userId: user!.id, displayName: "Afi K." });
    await db.insert(schema.userRoles).values({ userId: user!.id, roleId: 1 });
    return user!;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MAIL_TRANSPORT)
      .useValue({ send: vi.fn(async () => ({ messageId: "<test>" })) })
      .compile();
    app = moduleRef.createNestApplication();
    setupApp(app, loadEnv());
    await app.init();
    db = app.get(DATABASE);
    passwordHash = await hashPassword(PASSWORD);
  });

  afterAll(async () => {
    if (db && createdIds.length) {
      for (const table of [schema.sessions, schema.userRoles, schema.profiles]) {
        await db.delete(table).where(inArray(table.userId, createdIds));
      }
      await db.delete(schema.users).where(inArray(schema.users.id, createdIds));
    }
    await app?.close();
  });

  it("liste les appareils du compte et signale l'appareil en cours", async () => {
    const user = await createUser();
    await signIn(user.email, PHONE_UA);
    const laptop = await signIn(user.email, LAPTOP_UA);

    const response = await api().get("/api/v1/auth/sessions").set("Cookie", laptop.access).expect(200);
    const sessions = response.body.sessions as { current: boolean; userAgent: string; remember: boolean }[];
    expect(sessions).toHaveLength(2);
    expect(sessions.filter((s) => s.current)).toHaveLength(1);
    expect(sessions.find((s) => s.current)!.userAgent).toBe(LAPTOP_UA);
    expect(sessions.every((s) => s.remember)).toBe(true);
  });

  it("n'affiche ni les appareils d'un autre compte, ni ceux déjà déconnectés", async () => {
    const user = await createUser();
    const other = await createUser();
    await signIn(other.email, PHONE_UA);
    const mine = await signIn(user.email, LAPTOP_UA);
    const old = await signIn(user.email, PHONE_UA);
    await api().post("/api/v1/auth/logout").set("Cookie", old.refresh).expect(204);

    const response = await api().get("/api/v1/auth/sessions").set("Cookie", mine.access).expect(200);
    expect(response.body.sessions).toHaveLength(1);
  });

  it("déconnecte un autre appareil à distance : il ne peut plus renouveler sa session", async () => {
    const user = await createUser();
    const phone = await signIn(user.email, PHONE_UA);
    const laptop = await signIn(user.email, LAPTOP_UA);

    const list = await api().get("/api/v1/auth/sessions").set("Cookie", laptop.access).expect(200);
    const phoneId = (list.body.sessions as { id: string; current: boolean }[]).find((s) => !s.current)!.id;
    await api().delete(`/api/v1/auth/sessions/${phoneId}`).set("Cookie", laptop.access).expect(204);

    await api().post("/api/v1/auth/refresh").set("Cookie", phone.refresh).expect(401);
    // Son jeton d'accès n'a pas expiré, mais les actions sensibles vérifient la session en base.
    const blocked = await api().get("/api/v1/auth/sessions").set("Cookie", phone.access).expect(401);
    expect(blocked.body.code).toBe("session_revoked");
  });

  it("refuse de déconnecter l'appareil d'un autre compte", async () => {
    const user = await createUser();
    const other = await createUser();
    const otherLaptop = await signIn(other.email, LAPTOP_UA);
    const mine = await signIn(user.email, LAPTOP_UA);

    const list = await api().get("/api/v1/auth/sessions").set("Cookie", otherLaptop.access).expect(200);
    const otherId = (list.body.sessions as { id: string }[])[0]!.id;
    await api().delete(`/api/v1/auth/sessions/${otherId}`).set("Cookie", mine.access).expect(404);
    await api().post("/api/v1/auth/refresh").set("Cookie", otherLaptop.refresh).expect(200);
  });

  it("déconnecte tous les autres appareils et garde celui-ci", async () => {
    const user = await createUser();
    const phone = await signIn(user.email, PHONE_UA);
    const tablet = await signIn(user.email, PHONE_UA);
    const laptop = await signIn(user.email, LAPTOP_UA);

    const response = await api().post("/api/v1/auth/sessions/revoke-others").set("Cookie", laptop.access).expect(200);
    expect(response.body).toEqual({ revoked: 2 });
    await api().post("/api/v1/auth/refresh").set("Cookie", phone.refresh).expect(401);
    await api().post("/api/v1/auth/refresh").set("Cookie", tablet.refresh).expect(401);
    await api().post("/api/v1/auth/refresh").set("Cookie", laptop.refresh).expect(200);
  });

  it("exige d'être connecté", async () => {
    await api().get("/api/v1/auth/sessions").expect(401);
    await api().post("/api/v1/auth/sessions/revoke-others").expect(401);
  });
});
