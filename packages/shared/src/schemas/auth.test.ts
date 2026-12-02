import { describe, expect, it } from "vitest";
import { registerSchema, resendVerificationSchema } from "./auth";

const valid = {
  email: "  Afi.K@Exemple.BJ ",
  password: "un mot de passe long",
  displayName: " Afi K. ",
  acceptTerms: true,
};

describe("registerSchema", () => {
  it("normalise l'e-mail et le nom, et choisit le français par défaut", () => {
    expect(registerSchema.parse(valid)).toEqual({
      email: "afi.k@exemple.bj",
      password: "un mot de passe long",
      displayName: "Afi K.",
      locale: "fr",
      acceptTerms: true,
    });
  });

  it("refuse un mot de passe de moins de 10 caractères", () => {
    expect(registerSchema.safeParse({ ...valid, password: "court" }).success).toBe(false);
  });

  it("exige l'acceptation explicite des conditions", () => {
    expect(registerSchema.safeParse({ ...valid, acceptTerms: false }).success).toBe(false);
    expect(registerSchema.safeParse({ ...valid, acceptTerms: undefined }).success).toBe(false);
  });

  it("refuse une adresse invalide", () => {
    expect(resendVerificationSchema.safeParse({ email: "pas-une-adresse" }).success).toBe(false);
  });
});
