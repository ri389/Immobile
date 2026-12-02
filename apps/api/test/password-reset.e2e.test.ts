import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { and, eq, inArray, isNull } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { AppModule } from "../src/app.module";
import { hashPassword, verifyPassword } from "../src/auth/password";
import { loadEnv } from "../src/config/env";
import { DATABASE, type Database } from "../src/database/database.module";
import * as schema from "../src/database/schema";
import { MAIL_TRANSPORT, type MailMessage, type MailTransport } from "../src/mail/mail.types";
import { setupApp } from "../src/setup-app";

const OLD_PASSWORD = "ancien mot de passe";
const NEW_PASSWORD = "nouveau mot de passe solide";

/** Mot de passe oublié, de la demande du lien jusqu'à la connexion avec le nouveau mot de passe. */
describe("Mot de passe oublié (e2e)", () => {
  let app: INestApplication;
  let db: Database;
  const send = vi.fn<MailTransport["send"]>(async () => ({ messageId: "<test>" }));
  const createdIds: string[] = [];

  const api = () => request(app.getHttpServer());
  const mails = (tag: string): MailMessage[] =>
    send.mock.calls.map((call) => call[0]).filter((mail) => mail.tags?.includes(tag));
  const tokenOf = (mail: MailMessage) =>
    new URL(/https?:\/\/\S+token=[\w-]+/.exec(mail.text)![0]).searchParams.get("token")!;

  async function createUser(overrides: Partial<typeof schema.users.$inferInsert> = {}) {
    const email = `reset-${crypto.randomUUID()}@exemple.bj`;
    const [user] = await db
      .insert(schema.users)
      .values({
        email,
        passwordHash: await hashPassword(OLD_PASSWORD),
        status: "active",
        emailVerifiedAt: new Date(),
        ...overrides,
      })
      .returning();
    createdIds.push(user!.id);
    await db.insert(schema.profiles).values({ userId: user!.id, displayName: "Afi K." });
    await db.insert(schema.userRoles).values({ userId: user!.id, roleId: 1 });
    return user!;
  }

  async function requestLink(email: string) {
    await api().post("/api/v1/auth/forgot-password").send({ email }).expect(202);
    return tokenOf(mails("password-reset").at(-1)!);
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

  it("envoie un lien, change le mot de passe, déconnecte tout et prévient par e-mail", async () => {
    const user = await createUser();
    await api().post("/api/v1/auth/login").send({ email: user.email, password: OLD_PASSWORD }).expect(200);

    const token = await requestLink(user.email.toUpperCase());
    expect(mails("password-reset")[0]!.text).toContain("/fr/mot-de-passe-oublie/nouveau?token=");
    expect(mails("password-reset")[0]!.text).toContain("valable 1 heure");

    await api().post("/api/v1/auth/reset-password/check").send({ token }).expect(200, { valid: true });
    await api()
      .post("/api/v1/auth/reset-password")
      .send({ token, password: NEW_PASSWORD })
      .expect(200, { status: "password_reset" });

    const [after] = await db.select().from(schema.users).where(eq(schema.users.id, user.id));
    expect(await verifyPassword(after!.passwordHash, NEW_PASSWORD)).toBe(true);
    const open = await db
      .select()
      .from(schema.sessions)
      .where(and(eq(schema.sessions.userId, user.id), isNull(schema.sessions.revokedAt)));
    expect(open).toHaveLength(0);
    expect(mails("password-changed")).toHaveLength(1);

    await api().post("/api/v1/auth/login").send({ email: user.email, password: OLD_PASSWORD }).expect(401);
    await api().post("/api/v1/auth/login").send({ email: user.email, password: NEW_PASSWORD }).expect(200);
  });

  it("refuse un lien déjà utilisé et propose d'en demander un autre", async () => {
    const user = await createUser();
    const token = await requestLink(user.email);
    await api().post("/api/v1/auth/reset-password").send({ token, password: NEW_PASSWORD }).expect(200);

    await api().post("/api/v1/auth/reset-password/check").send({ token }).expect(200, { valid: false });
    const again = await api().post("/api/v1/auth/reset-password").send({ token, password: NEW_PASSWORD }).expect(400);
    expect(again.body.code).toBe("invalid_or_expired_token");
  });

  it("refuse un lien expiré", async () => {
    const user = await createUser();
    const token = await requestLink(user.email);
    await db
      .update(schema.emailTokens)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(schema.emailTokens.userId, user.id));
    await api().post("/api/v1/auth/reset-password/check").send({ token }).expect(200, { valid: false });
    await api().post("/api/v1/auth/reset-password").send({ token, password: NEW_PASSWORD }).expect(400);
  });

  it("refuse un mot de passe courant sans consommer le lien", async () => {
    const user = await createUser();
    const token = await requestLink(user.email);
    const common = await api()
      .post("/api/v1/auth/reset-password")
      .send({ token, password: "motdepasse123" })
      .expect(400);
    expect(common.body.code).toBe("password_too_common");
    await api().post("/api/v1/auth/reset-password/check").send({ token }).expect(200, { valid: true });
  });

  it("répond de la même façon pour une adresse inconnue, sans envoyer d'e-mail", async () => {
    const response = await api()
      .post("/api/v1/auth/forgot-password")
      .send({ email: "personne-reset@exemple.bj" })
      .expect(202);
    expect(response.body.status).toBe("check_inbox");
    expect(send).not.toHaveBeenCalled();
  });

  it("limite l'envoi à 3 liens par heure et n'accepte que le dernier", async () => {
    const user = await createUser();
    const first = await requestLink(user.email);
    await requestLink(user.email);
    const third = await requestLink(user.email);
    await api().post("/api/v1/auth/forgot-password").send({ email: user.email }).expect(202);
    expect(mails("password-reset")).toHaveLength(3);

    await api().post("/api/v1/auth/reset-password/check").send({ token: first }).expect(200, { valid: false });
    await api().post("/api/v1/auth/reset-password/check").send({ token: third }).expect(200, { valid: true });
  });

  it("débloque un compte bloqué et confirme une adresse en attente", async () => {
    const user = await createUser({
      status: "pending",
      emailVerifiedAt: null,
      failedLoginCount: 7,
      lockedUntil: new Date(Date.now() + 3_600_000),
    });
    const token = await requestLink(user.email);
    await api().post("/api/v1/auth/reset-password").send({ token, password: NEW_PASSWORD }).expect(200);

    const [after] = await db.select().from(schema.users).where(eq(schema.users.id, user.id));
    expect(after).toMatchObject({ status: "active", failedLoginCount: 0, lockedUntil: null });
    expect(after!.emailVerifiedAt).toBeInstanceOf(Date);
    await api().post("/api/v1/auth/login").send({ email: user.email, password: NEW_PASSWORD }).expect(200);
  });

  it("ne réactive pas un compte suspendu", async () => {
    const user = await createUser({ status: "suspended" });
    const token = await requestLink(user.email);
    await api().post("/api/v1/auth/reset-password").send({ token, password: NEW_PASSWORD }).expect(200);
    const login = await api()
      .post("/api/v1/auth/login")
      .send({ email: user.email, password: NEW_PASSWORD })
      .expect(403);
    expect(login.body.code).toBe("account_suspended");
  });
});
