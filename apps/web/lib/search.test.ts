import { describe, expect, it } from "vitest";
import { parseSearchParams, toQuery } from "./search";

describe("parseSearchParams", () => {
  it("lit les critères de l'URL et ne garde que les clés connues", () => {
    const parsed = parseSearchParams({ transaction: "rent", maxPrice: "150000", zone: "", utm_source: "x" });
    expect(parsed.ok).toBe(true);
    expect(parsed.query).toEqual({ transaction: "rent", maxPrice: "150000" });
    expect(parsed.criteria).toMatchObject({ transaction: "rent", maxPrice: 150000, sort: "relevance", page: 1 });
  });

  it("signale un prix minimum supérieur au maximum et cherche sans ces critères", () => {
    const parsed = parseSearchParams({ minPrice: "300000", maxPrice: "100000" });
    expect(parsed.ok).toBe(false);
    expect(parsed.query).toEqual({});
  });

  it("transmet le filtre « vendeurs vérifiés » et les listes", () => {
    const parsed = parseSearchParams({ verified: "1", type: "apartment,villa" });
    expect(parsed.query).toEqual({ verified: "1", type: "apartment,villa" });
    expect(parsed.criteria.type).toEqual(["apartment", "villa"]);
  });
});

describe("toQuery", () => {
  it("remplace une valeur et revient à la première page", () => {
    expect(toQuery({ zone: "cotonou", page: "3" }, { transaction: "rent" })).toEqual({
      zone: "cotonou",
      transaction: "rent",
    });
  });

  it("garde la page quand on la change explicitement", () => {
    expect(toQuery({ zone: "cotonou" }, { page: "2" })).toEqual({ zone: "cotonou", page: "2" });
  });

  it("retire un filtre vidé", () => {
    expect(toQuery({ zone: "cotonou", type: "villa" }, { type: undefined })).toEqual({ zone: "cotonou" });
  });
});
