import { eq, inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { loadEnv } from "../src/config/env";
import type { Database } from "../src/database/database.module";
import * as schema from "../src/database/schema";
import { EmailTokensService, hashEmailToken } from "../src/email-tokens/email-tokens.service";
import { EmailVerificationService } from "../src/email-tokens/email-verification.service";
import { MailService, type VerifyEmailMail } from "../src/mail/mail.service";

/** Parcours complet sur la vraie base : envoi du lien, puis confirmation de l'adresse. */
describe("Confirmation de l'adresse e-mail", () => {
  const env = loadEnv();
  const pool = new Pool({ connectionString: env.DATABASE_URL, max: 2 });
  const db = drizzle(pool, { schema }) as Database;
  const tokens = new EmailTokensService(db);
  const sendVerifyEmail = vi.fn<(mail: VerifyEmailMail) => Promise<{ messageId: string }>>(
    async () => ({ messageId: "<test>" }),
  );
  const verification = new EmailVerificationService(env, db, tokens, {
    sendVerifyEmail,
  } as unknown as MailService);
  const createdUsers: string[] = [];

  beforeEach(() => sendVerifyEmail.mockClear());

  afterAll(async () => {
    if (createdUsers.length) {
      await db.delete(schema.emailTokens).where(inArray(schema.emailTokens.userId, createdUsers));
      await db.delete(schema.profiles).where(inArray(schema.profiles.userId, createdUsers));
      await db.delete(schema.users).where(inArray(schema.users.id, createdUsers));
    }
    await pool.end();
  });

  async function createUser() {
    const [user] = await db
      .insert(schema.users)
      .values({ email: `test-${crypto.randomUUID()}@exemple.bj`, passwordHash: "x", locale: "en" })
      .returning();
    createdUsers.push(user!.id);
    await db.insert(schema.profiles).values({ userId: user!.id, displayName: "Afi K." });
    return user!;
  }

  const lastToken = () => sendVerifyEmail.mock.calls.at(-1)![0].token;

  it("envoie un lien puis active le compte quand il est ouvert", async () => {
    const user = await createUser();
    await verification.sendVerification(user.id);

    expect(sendVerifyEmail).toHaveBeenCalledOnce();
    const mail = sendVerifyEmail.mock.calls[0]![0];
    expect(mail).toMatchObject({ to: { email: user.email, name: "Afi K." }, locale: "en" });

    const [stored] = await db.select().from(schema.emailTokens).where(eq(schema.emailTokens.userId, user.id));
    expect(stored!.tokenHash).toBe(hashEmailToken(mail.token));
    expect(stored!.tokenHash).not.toBe(mail.token);

    expect(await verification.confirm(mail.token)).toBe(true);
    const [after] = await db.select().from(schema.users).where(eq(schema.users.id, user.id));
    expect(after!.status).toBe("active");
    expect(after!.emailVerifiedAt).toBeInstanceOf(Date);
  });

  it("refuse un lien déjà utilisé, inconnu ou expiré", async () => {
    const user = await createUser();
    await verification.sendVerification(user.id);
    const token = lastToken();
    expect(await verification.confirm(token)).toBe(true);
    expect(await verification.confirm(token)).toBe(false);
    expect(await verification.confirm("inconnu")).toBe(false);

    const other = await createUser();
    const expired = await tokens.issue(other.id, "verify_email", -1000);
    expect(await verification.confirm(expired)).toBe(false);
  });

  it("n'accepte que le dernier lien envoyé", async () => {
    const user = await createUser();
    await verification.sendVerification(user.id);
    const first = lastToken();
    await verification.sendVerification(user.id);
    const second = lastToken();

    expect(await verification.confirm(first)).toBe(false);
    expect(await verification.confirm(second)).toBe(true);
  });

  it("ne renvoie rien si l'adresse est déjà confirmée", async () => {
    const user = await createUser();
    await verification.sendVerification(user.id);
    await verification.confirm(lastToken());
    sendVerifyEmail.mockClear();

    await verification.sendVerification(user.id);
    expect(sendVerifyEmail).not.toHaveBeenCalled();
  });

  it("refuse un jeton d'un autre usage", async () => {
    const user = await createUser();
    const reset = await tokens.issue(user.id, "reset_password", 60_000);
    expect(await verification.confirm(reset)).toBe(false);
  });
});
