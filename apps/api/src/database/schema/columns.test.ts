import { describe, expect, it } from "vitest";
import { parseEwkbPoint } from "./columns";

describe("parseEwkbPoint", () => {
  it("décode un point PostGIS avec SRID (Cotonou)", () => {
    // SELECT ST_SetSRID(ST_MakePoint(2.4183, 6.3654), 4326)::geography
    const hex = "0101000020E61000009B559FABAD58034067D5E76A2B761940";
    expect(parseEwkbPoint(hex)).toEqual({ lng: 2.4183, lat: 6.3654 });
  });
});
