import { describe, expect, it } from "vitest";
import { demoListings } from "./demo-listings";
import { filterDemoListings, parseSearchParams } from "./search";

describe("parseSearchParams", () => {
  it("lit les critères de l'URL", () => {
    const parsed = parseSearchParams({ transaction: "rent", maxPrice: "150000", zone: "" });
    expect(parsed.ok).toBe(true);
    expect(parsed.criteria).toMatchObject({ transaction: "rent", maxPrice: 150000 });
  });

  it("signale un prix minimum supérieur au maximum", () => {
    const parsed = parseSearchParams({ minPrice: "300000", maxPrice: "100000" });
    expect(parsed.ok).toBe(false);
  });
});

describe("filterDemoListings", () => {
  it("trouve « Louer, Cotonou, max 150 000 FCFA » (scénario M3)", () => {
    const { criteria } = parseSearchParams({ transaction: "rent", zone: "cotonou", maxPrice: "150000" });
    const results = filterDemoListings(demoListings, criteria);
    expect(results.map((listing) => listing.slug)).toEqual(["studio-akpakpa-cotonou-demo"]);
  });

  it("ignore les accents dans la zone", () => {
    const { criteria } = parseSearchParams({ zone: "fidjrosse" });
    expect(filterDemoListings(demoListings, criteria)).toHaveLength(1);
  });

  it("filtre par type de bien", () => {
    const { criteria } = parseSearchParams({ type: "house" });
    expect(filterDemoListings(demoListings, criteria)).toHaveLength(2);
  });
});
