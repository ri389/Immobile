import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { LEGAL_DOCUMENTS_VERSION } from "@immobile/shared";
import { eq, inArray } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { AppModule } from "../src/app.module";
import { loadEnv } from "../src/config/env";
import { DATABASE, type Database } from "../src/database/database.module";
import * as schema from "../src/database/schema";
import { MAIL_TRANSPORT, type MailMessage, type MailTransport } from "../src/mail/mail.types";
import { setupApp } from "../src/setup-app";

/**
 * Inscription, confirmation et renvoi du lien, de la requête HTTP jusqu'à la base.
 * Les e-mails sont capturés au lieu d'être envoyés. Exige une base migrée et amorcée.
 */
describe("Authentification (e2e)", () => {
  let app: INestApplication;
  let db: Database;
  const send = vi.fn<MailTransport["send"]>(async () => ({ messageId: "<test>" }));
  const emails: string[] = [];

  const newEmail = () => {
    const email = `e2e-${crypto.randomUUID()}@exemple.bj`;
    emails.push(email);
    return email;
  };
  const registration = (email: string) => ({
    email,
    password: "un mot de passe long",
    displayName: "Afi K.",
    locale: "fr",
    acceptTerms: true,
  });
  const api = () => request(app.getHttpServer());
  const lastMail = (): MailMessage => send.mock.calls.at(-1)![0];
  const tokenOf = (mail: MailMessage) => new URL(/https?:\/\/\S+token=[\w-]+/.exec(mail.text)![0]).searchParams.get("token")!;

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
    if (db && emails.length) {
      const ids = (
        await db.select({ id: schema.users.id }).from(schema.users).where(inArray(schema.users.email, emails))
      ).map((row) => row.id);
      if (ids.length) {
        await db.delete(schema.emailTokens).where(inArray(schema.emailTokens.userId, ids));
        await db.delete(schema.consents).where(inArray(schema.consents.userId, ids));
        await db.delete(schema.userRoles).where(inArray(schema.userRoles.userId, ids));
        await db.delete(schema.profiles).where(inArray(schema.profiles.userId, ids));
        await db.delete(schema.users).where(inArray(schema.users.id, ids));
      }
    }
    await app?.close();
  });

  it("inscrit, envoie le lien, puis active le compte à la confirmation", async () => {
    const email = newEmail();
    const response = await api().post("/api/v1/auth/register").send(registration(email.toUpperCase())).expect(202);
    expect(response.body.status).toBe("check_inbox");

    const [user] = await db.select().from(schema.users).where(eq(schema.users.email, email));
    expect(user).toMatchObject({ status: "pending", locale: "fr", emailVerifiedAt: null });
    expect(user!.passwordHash).toMatch(/^\$argon2id\$/);

    const userConsents = await db.select().from(schema.consents).where(eq(schema.consents.userId, user!.id));
    expect(userConsents.map((c) => c.kind).sort()).toEqual(["privacy", "terms"]);
    expect(userConsents[0]!.version).toBe(LEGAL_DOCUMENTS_VERSION);
    const [role] = await db
      .select({ code: schema.roles.code })
      .from(schema.userRoles)
      .innerJoin(schema.roles, eq(schema.roles.id, schema.userRoles.roleId))
      .where(eq(schema.userRoles.userId, user!.id));
    expect(role!.code).toBe("client");

    expect(send).toHaveBeenCalledOnce();
    expect(lastMail().to.email).toBe(email);
    const token = tokenOf(lastMail());

    await api().post("/api/v1/auth/verify-email").send({ token }).expect(200, { status: "verified" });
    const [after] = await db.select().from(schema.users).where(eq(schema.users.id, user!.id));
    expect(after!.status).toBe("active");

    const reused = await api().post("/api/v1/auth/verify-email").send({ token }).expect(400);
    expect(reused.body.code).toBe("invalid_or_expired_token");
  });

  it("répond de façon neutre à une double inscription, sans e-mail ni nouveau compte", async () => {
    const email = newEmail();
    await api().post("/api/v1/auth/register").send(registration(email)).expect(202);
    send.mockClear();

    const second = await api()
      .post("/api/v1/auth/register")
      .send({ ...registration(email), displayName: "Autre" })
      .expect(202);
    expect(second.body.status).toBe("check_inbox");
    expect(send).not.toHaveBeenCalled();
    const accounts = await db.select().from(schema.users).where(eq(schema.users.email, email));
    expect(accounts).toHaveLength(1);
  });

  it("refuse un mot de passe courant ou des conditions non acceptées", async () => {
    const common = await api()
      .post("/api/v1/auth/register")
      .send({ ...registration(newEmail()), password: "Azerty12345" })
      .expect(400);
    expect(common.body.code).toBe("password_too_common");

    const terms = await api()
      .post("/api/v1/auth/register")
      .send({ ...registration(newEmail()), acceptTerms: false })
      .expect(400);
    expect(terms.body.issues[0].path).toBe("acceptTerms");
    expect(send).not.toHaveBeenCalled();
  });

  it("renvoie le lien au plus 3 fois par heure, avec la même réponse pour une adresse inconnue", async () => {
    const email = newEmail();
    await api().post("/api/v1/auth/register").send(registration(email)).expect(202);
    send.mockClear();

    for (let i = 0; i < 3; i++) {
      await api().post("/api/v1/auth/resend-verification").send({ email }).expect(202);
    }
    // L'inscription compte pour un envoi : seuls 2 renvois passent dans l'heure.
    expect(send).toHaveBeenCalledTimes(2);

    const unknown = await api()
      .post("/api/v1/auth/resend-verification")
      .send({ email: "inconnu-e2e@exemple.bj" })
      .expect(202);
    expect(unknown.body.status).toBe("check_inbox");
    expect(send).toHaveBeenCalledTimes(2);
  });
});
