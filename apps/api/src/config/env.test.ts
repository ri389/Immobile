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
});
