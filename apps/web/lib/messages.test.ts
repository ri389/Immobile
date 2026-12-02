import { describe, expect, it } from "vitest";
import en from "../messages/en.json";
import fr from "../messages/fr.json";

function keys(value: unknown, prefix = ""): string[] {
  if (value === null || typeof value !== "object") return [prefix];
  return Object.entries(value).flatMap(([key, child]) => keys(child, prefix ? `${prefix}.${key}` : key));
}

describe("traductions", () => {
  it("le français et l'anglais ont exactement les mêmes clés (M17)", () => {
    expect(keys(en).sort()).toEqual(keys(fr).sort());
  });
});
