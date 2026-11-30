import { describe, expect, it } from "vitest";
import {
  beninPointSchema,
  formatPriceXof,
  isLocale,
  listingSearchSchema,
  priceXofSchema,
} from "./index";

describe("listingSearchSchema", () => {
  it("applique les valeurs par défaut", () => {
    const result = listingSearchSchema.parse({});
    expect(result).toMatchObject({ page: 1, pageSize: 20, sort: "relevance" });
  });

  it("convertit les paramètres d'URL", () => {
    const result = listingSearchSchema.parse({ transaction: "rent", maxPrice: "150000", page: "2" });
    expect(result.maxPrice).toBe(150000);
    expect(result.page).toBe(2);
  });

  it("refuse un prix minimum supérieur au maximum (M3)", () => {
    const result = listingSearchSchema.safeParse({ minPrice: "200000", maxPrice: "100000" });
    expect(result.success).toBe(false);
  });

  it("refuse une transaction inconnue", () => {
    expect(listingSearchSchema.safeParse({ transaction: "lease" }).success).toBe(false);
  });
});

describe("priceXofSchema", () => {
  it("n'accepte que des entiers positifs (RG-ANN-08)", () => {
    expect(priceXofSchema.safeParse(150000).success).toBe(true);
    expect(priceXofSchema.safeParse(0).success).toBe(false);
    expect(priceXofSchema.safeParse(1500.5).success).toBe(false);
  });
});

describe("beninPointSchema", () => {
  it("accepte Cotonou et Parakou, refuse Abidjan et Niamey (RG-GEO-01)", () => {
    expect(beninPointSchema.safeParse({ lat: 6.3654, lng: 2.4183 }).success).toBe(true);
    expect(beninPointSchema.safeParse({ lat: 9.3372, lng: 2.6303 }).success).toBe(true);
    expect(beninPointSchema.safeParse({ lat: 5.36, lng: -4.0 }).success).toBe(false);
    expect(beninPointSchema.safeParse({ lat: 13.51, lng: 2.11 }).success).toBe(false);
  });
});

describe("helpers", () => {
  it("formate les prix en FCFA", () => {
    expect(formatPriceXof(150000, "fr")).toBe("150 000 FCFA");
    expect(formatPriceXof(150000, "en")).toBe("150,000 FCFA");
  });

  it("reconnaît les langues prises en charge", () => {
    expect(isLocale("fr")).toBe(true);
    expect(isLocale("de")).toBe(false);
  });
});
