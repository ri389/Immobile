import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { eq, inArray } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { AppModule } from "../src/app.module";
import { lockMinutesFor } from "../src/auth/auth.service";
import { ACCESS_COOKIE, REFRESH_COOKIE, SESSION_HINT_COOKIE } from "../src/auth/cookies";
import { hashPassword } from "../src/auth/password";
import { loadEnv } from "../src/config/env";
import { DATABASE, type Database } from "../src/database/database.module";
import * as schema from "../src/database/schema";
import { MAIL_TRANSPORT, type MailTransport } from "../src/mail/mail.types";
import { setupApp } from "../src/setup-app";

const PASSWORD = "un mot de passe long";

/** Connexion, sessions et blocage, de la requête HTTP jusqu'à la base. */
describe("Connexion (e2e)", () => {
  let app: INestApplication;
  let db: Database;
  let passwordHash: string;
  const send = vi.fn<MailTransport["send"]>(async () => ({ messageId: "<test>" }));
  const createdIds: string[] = [];

  const api = () => request(app.getHttpServer());

  /** Valeur d'un cookie posé par la réponse (« nom=valeur; … »). */
  function cookieValue(response: request.Response, name: string): string | undefined {
    const header = response.headers["set-cookie"] as unknown as string[] | undefined;
    const line = header?.find((c) => c.startsWith(`${name}=`));
    return line ? decodeURIComponent(line.slice(name.length + 1).split(";")[0]!) : undefined;
  }
  const cookieLine = (response: request.Response, name: string) =>
    (response.headers["set-cookie"] as unknown as string[]).find((c) => c.startsWith(`${name}=`))!;

  async function createUser(overrides: Partial<typeof schema.users.$inferInsert> = {}) {
    const email = `login-${crypto.randomUUID()}@exemple.bj`;
    const [user] = await db
      .insert(schema.users)
      .values({ email, passwordHash, status: "active", emailVerifiedAt: new Date(), ...overrides })
      .returning();
    createdIds.push(user!.id);
    await db.insert(schema.profiles).values({ userId: user!.id, displayName: "Afi K." });
    await db.insert(schema.userRoles).values({ userId: user!.id, roleId: 1 });
    return user!;
  }
  const login = (email: string, password = PASSWORD, remember = false) =>
    api().post("/api/v1/auth/login").send({ email, password, remember });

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
  });

  beforeEach(() => send.mockClear());

  afterAll(async () => {
    if (db && createdIds.length) {
      for (const table of [schema.sessions, schema.emailTokens, schema.userRoles, schema.profiles]) {
        await db.delete(table).where(inArray(table.userId, createdIds));
      }
      await db.delete(schema.users).where(inArray(schema.users.id, createdIds));
    }
    await app?.close();
  });

  it("connecte, pose des cookies HttpOnly et reconnaît l'utilisateur", async () => {
    const user = await createUser();
    const response = await login(user.email.toUpperCase()).expect(200);
    expect(response.body.user).toMatchObject({ id: user.id, displayName: "Afi K.", roles: ["client"] });

    expect(cookieLine(response, ACCESS_COOKIE)).toMatch(/HttpOnly/i);
    expect(cookieLine(response, ACCESS_COOKIE)).toMatch(/SameSite=Lax/i);
    expect(cookieLine(response, REFRESH_COOKIE)).toMatch(/Path=\/api\/v1\/auth/);
    // Sans « Se souvenir de moi » : cookie de session, sans date d'expiration.
    expect(cookieLine(response, REFRESH_COOKIE)).not.toMatch(/Expires=/i);
    // Le témoin de session est lisible par le site, mais ne contient aucun secret.
    expect(cookieLine(response, SESSION_HINT_COOKIE)).not.toMatch(/HttpOnly/i);
    expect(cookieValue(response, SESSION_HINT_COOKIE)).toBe("1");

    const access = cookieValue(response, ACCESS_COOKIE)!;
    const me = await api().get("/api/v1/auth/me").set("Cookie", `${ACCESS_COOKIE}=${access}`).expect(200);
    expect(me.body.user.email).toBe(user.email);

    const [after] = await db.select().from(schema.users).where(eq(schema.users.id, user.id));
    expect(after!.lastLoginAt).toBeInstanceOf(Date);
  });

  it("garde le cookie de renouvellement 30 jours avec « Se souvenir de moi »", async () => {
    const user = await createUser();
    const response = await login(user.email, PASSWORD, true).expect(200);
    expect(cookieLine(response, REFRESH_COOKIE)).toMatch(/Expires=/i);
  });

  it("refuse /auth/me sans jeton ou avec un jeton falsifié", async () => {
    await api().get("/api/v1/auth/me").expect(401);
    await api().get("/api/v1/auth/me").set("Cookie", `${ACCESS_COOKIE}=faux.jeton.signe`).expect(401);
  });

  it("répond de la même façon à un e-mail inconnu et à un mauvais mot de passe", async () => {
    const user = await createUser();
    const wrong = await login(user.email, "pas le bon mot de passe").expect(401);
    const unknown = await login("personne-e2e@exemple.bj").expect(401);
    expect(wrong.body.code).toBe("invalid_credentials");
    expect(unknown.body).toEqual(wrong.body);
  });

  it("bloque après 5 échecs, prévient par e-mail et refuse même le bon mot de passe", async () => {
    const user = await createUser();
    for (let i = 0; i < 4; i++) await login(user.email, "mauvais").expect(401);
    expect(send).not.toHaveBeenCalled();

    const locked = await login(user.email, "mauvais").expect(423);
    expect(locked.body).toMatchObject({ code: "account_locked", retryAfterSeconds: 15 * 60 });
    expect(locked.headers["retry-after"]).toBe(String(15 * 60));
    expect(send).toHaveBeenCalledOnce();
    expect(send.mock.calls[0]![0]).toMatchObject({ to: { email: user.email }, tags: ["security", "account-locked"] });

    await login(user.email).expect(423);
  });

  it("double la durée du blocage à chaque nouvel échec", () => {
    expect([4, 5, 6, 7, 20].map(lockMinutesFor)).toEqual([0, 15, 30, 60, 15 * 64]);
  });

  it("remet le compteur d'échecs à zéro après une connexion réussie", async () => {
    const user = await createUser();
    for (let i = 0; i < 4; i++) await login(user.email, "mauvais").expect(401);
    await login(user.email).expect(200);
    await login(user.email, "mauvais").expect(401);
    const [after] = await db.select().from(schema.users).where(eq(schema.users.id, user.id));
    expect(after!.failedLoginCount).toBe(1);
  });

  it("refuse un compte non confirmé et renvoie le lien de confirmation", async () => {
    const user = await createUser({ status: "pending", emailVerifiedAt: null });
    const response = await login(user.email).expect(403);
    expect(response.body.code).toBe("email_not_verified");
    expect(send).toHaveBeenCalledOnce();
    expect(send.mock.calls[0]![0].tags).toEqual(["signup"]);
  });

  it("refuse un compte suspendu avec un message de recours", async () => {
    const user = await createUser({ status: "suspended" });
    const response = await login(user.email).expect(403);
    expect(response.body.code).toBe("account_suspended");
    expect(response.body.message).toMatch(/contester/);
  });

  it("fait tourner le jeton de renouvellement et révoque la session si un ancien jeton est rejoué", async () => {
    const user = await createUser();
    const first = cookieValue(await login(user.email).expect(200), REFRESH_COOKIE)!;

    const refreshed = await api()
      .post("/api/v1/auth/refresh")
      .set("Cookie", `${REFRESH_COOKIE}=${first}`)
      .expect(200);
    const second = cookieValue(refreshed, REFRESH_COOKIE)!;
    expect(second).not.toBe(first);
    expect(cookieValue(refreshed, ACCESS_COOKIE)).toBeTruthy();

    // Ancien jeton présenté après le délai de grâce : vol présumé, toute la session tombe.
    const [session] = await db.select().from(schema.sessions).where(eq(schema.sessions.userId, user.id));
    await db
      .update(schema.sessions)
      .set({ rotatedAt: new Date(Date.now() - 5 * 60_000) })
      .where(eq(schema.sessions.id, session!.id));
    const replay = await api().post("/api/v1/auth/refresh").set("Cookie", `${REFRESH_COOKIE}=${first}`).expect(401);
    expect(replay.body.code).toBe("session_revoked");
    await api().post("/api/v1/auth/refresh").set("Cookie", `${REFRESH_COOKIE}=${second}`).expect(401);
  });

  it("tolère deux onglets qui renouvellent en même temps", async () => {
    const user = await createUser();
    const first = cookieValue(await login(user.email).expect(200), REFRESH_COOKIE)!;
    const a = await api().post("/api/v1/auth/refresh").set("Cookie", `${REFRESH_COOKIE}=${first}`).expect(200);
    // Le second onglet présente encore l'ancien jeton juste après la rotation.
    const b = await api().post("/api/v1/auth/refresh").set("Cookie", `${REFRESH_COOKIE}=${first}`).expect(200);
    expect(cookieValue(b, ACCESS_COOKIE)).toBeTruthy();
    expect(cookieValue(b, REFRESH_COOKIE)).toBeUndefined();
    await api()
      .post("/api/v1/auth/refresh")
      .set("Cookie", `${REFRESH_COOKIE}=${cookieValue(a, REFRESH_COOKIE)}`)
      .expect(200);
  });

  it("déconnecte : la session est révoquée et les cookies effacés", async () => {
    const user = await createUser();
    const refresh = cookieValue(await login(user.email).expect(200), REFRESH_COOKIE)!;
    const out = await api().post("/api/v1/auth/logout").set("Cookie", `${REFRESH_COOKIE}=${refresh}`).expect(204);
    expect(cookieLine(out, ACCESS_COOKIE)).toMatch(/Expires=Thu, 01 Jan 1970/);
    await api().post("/api/v1/auth/refresh").set("Cookie", `${REFRESH_COOKIE}=${refresh}`).expect(401);
  });
});
