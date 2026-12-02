import { describe, expect, it } from "vitest";
import { demoListings } from "./demo-listings";
import { filterDemoListings, parseSearchParams, toQuery } from "./search";

describe("parseSearchParams", () => {
  it("lit les critères de l'URL", () => {
    const parsed = parseSearchParams({ transaction: "rent", maxPrice: "150000", zone: "" });
    expect(parsed.ok).toBe(true);
    expect(parsed.criteria).toMatchObject({ transaction: "rent", maxPrice: 150000 });
    expect(parsed.verifiedOnly).toBe(false);
  });

  it("signale un prix minimum supérieur au maximum", () => {
    const parsed = parseSearchParams({ minPrice: "300000", maxPrice: "100000" });
    expect(parsed.ok).toBe(false);
  });

  it("lit le filtre « vendeurs vérifiés »", () => {
    expect(parseSearchParams({ verified: "1" }).verifiedOnly).toBe(true);
  });
});

describe("filterDemoListings", () => {
  it("trouve « Louer, Cotonou, max 150 000 FCFA » (scénario M3)", () => {
    const { criteria } = parseSearchParams({ transaction: "rent", zone: "cotonou", maxPrice: "150000" });
    const results = filterDemoListings(demoListings, criteria);
    expect(results.map((listing) => listing.slug)).toEqual([
      "studio-akpakpa-cotonou-demo",
      "appartement-gbegamey-cotonou-demo",
    ]);
  });

  it("ignore les accents dans la zone", () => {
    const { criteria } = parseSearchParams({ zone: "fidjrosse", transaction: "rent" });
    expect(filterDemoListings(demoListings, criteria)).toHaveLength(2);
  });

  it("filtre par type de bien", () => {
    const { criteria } = parseSearchParams({ type: "land" });
    expect(filterDemoListings(demoListings, criteria)).toHaveLength(1);
  });

  it("ne garde que les vendeurs vérifiés", () => {
    const { criteria, verifiedOnly } = parseSearchParams({ transaction: "rent", verified: "1" });
    const results = filterDemoListings(demoListings, criteria, { verifiedOnly });
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((listing) => listing.sellerVerified)).toBe(true);
  });

  it("trie par prix croissant", () => {
    const { criteria } = parseSearchParams({ transaction: "rent", sort: "price_asc" });
    const prices = filterDemoListings(demoListings, criteria).map((listing) => listing.priceXof);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
  });
});

describe("toQuery", () => {
  it("remplace et retire des critères", () => {
    expect(toQuery({ zone: "Cotonou", verified: "1" }, { verified: undefined, type: "villa" })).toEqual({
      zone: "Cotonou",
      type: "villa",
    });
  });
});
