import { describe, expect, it } from "vitest";
import { parseEnv } from "./env";

describe("parseEnv", () => {
  it("applique les valeurs par défaut", () => {
    const env = parseEnv({ DATABASE_URL: "postgres://u:p@localhost:5432/db" });
    expect(env).toMatchObject({ PORT: 4000, NODE_ENV: "development", SWAGGER_ENABLED: true });
  });

  it("refuse de démarrer sans base de données", () => {
    expect(() => parseEnv({})).toThrow(/DATABASE_URL/);
  });

  it("convertit les booléens textuels", () => {
    const env = parseEnv({ DATABASE_URL: "postgresql://x", SWAGGER_ENABLED: "false" });
    expect(env.SWAGGER_ENABLED).toBe(false);
  });

  it("envoie les e-mails dans la console par défaut", () => {
    const env = parseEnv({ DATABASE_URL: "postgres://x", BREVO_API_KEY: "" });
    expect(env).toMatchObject({ MAIL_TRANSPORT: "console", EMAIL_VERIFY_TTL_HOURS: 24 });
    expect(env.BREVO_API_KEY).toBeUndefined();
  });

  it("applique la valeur par défaut d'une variable laissée vide", () => {
    const env = parseEnv({ DATABASE_URL: "postgres://x", MAIL_FROM_EMAIL: "", PORT: "" });
    expect(env).toMatchObject({ MAIL_FROM_EMAIL: "no-reply@immobile.bj", PORT: 4000 });
  });

  it("exige la clé Brevo quand Brevo est choisi", () => {
    expect(() => parseEnv({ DATABASE_URL: "postgres://x", MAIL_TRANSPORT: "brevo" })).toThrow(
      /BREVO_API_KEY/,
    );
  });

  it("désactive la documentation et exige Brevo en production", () => {
    const base = { DATABASE_URL: "postgresql://x", NODE_ENV: "production", AUTH_SECRET: "x".repeat(32) };
    expect(() => parseEnv(base)).toThrow(/MAIL_TRANSPORT/);
    const env = parseEnv({ ...base, MAIL_TRANSPORT: "brevo", BREVO_API_KEY: "cle", TRUST_PROXY: "1" });
    expect(env).toMatchObject({ SWAGGER_ENABLED: false, TRUST_PROXY: 1 });
  });
});
