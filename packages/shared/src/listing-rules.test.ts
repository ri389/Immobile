import { describe, expect, it } from "vitest";
import { detectContactDetails, detectFraudSignals, listingSlug } from "./listing-rules";
import { listingDraftSchema, listingQuerySchema, videoLinkSchema } from "./schemas/listings";

describe("detectContactDetails (RG-ANN-05)", () => {
  it.each([
    ["Appelez le 97 12 34 56 pour visiter", ["phone"]],
    ["Contact : +229 01 97 12 34 56", ["phone"]],
    ["Numéro 0197123456", ["phone"]],
    ["Écrivez à vendeur@exemple.bj", ["email"]],
    ["vendeur arobase gmail point com", ["email"]],
    ["Joignable sur WhatsApp uniquement", ["messaging"]],
    ["Voir https://wa.me/22997123456", ["phone", "messaging", "link"]],
  ])("bloque « %s »", (text, kinds) => {
    expect(detectContactDetails(text).sort()).toEqual([...kinds].sort());
  });

  it.each([
    "Loyer de 150 000 FCFA par mois, caution 2 mois",
    "Terrain de 500 m² à 25 000 000 F CFA",
    "Prix : 45.000.000 francs, négociable",
    "Villa de 2019, 4 chambres, 3 salles de bain, 1 200 m2",
    "À 200 m de la pharmacie de Fidjrossè, 3e von à gauche",
  ])("accepte « %s »", (text) => {
    expect(detectContactDetails(text)).toEqual([]);
  });
});

describe("detectFraudSignals", () => {
  it("repère les demandes de paiement avant visite", () => {
    expect(detectFraudSignals("Frais de dossier de 10 000 F à envoyer par Western Union")).toBe(true);
    expect(detectFraudSignals("Paiement de l'avance avant la visite")).toBe(true);
    expect(detectFraudSignals("Visite possible le samedi, avance de 3 mois à la signature")).toBe(false);
  });
});

describe("listingSlug", () => {
  it("produit une adresse lisible sans accents", () => {
    expect(listingSlug("Appartement 3 chambres à Fidjrossè, l’idéal !", "4f2a9c")).toBe(
      "appartement-3-chambres-a-fidjrosse-lideal-4f2a9c",
    );
    expect(listingSlug("", "4f2a9c")).toBe("4f2a9c");
  });
});

describe("schémas des annonces", () => {
  it("refuse une position hors du Bénin", () => {
    expect(listingDraftSchema.safeParse({ location: { lat: 48.85, lng: 2.35 } }).success).toBe(false);
  });

  it("lit les filtres de l'URL", () => {
    const query = listingQuerySchema.parse({
      type: "apartment,villa",
      amenities: "parking",
      furnished: "true",
      bbox: "2.30,6.33,2.45,6.40",
    });
    expect(query).toMatchObject({
      type: ["apartment", "villa"],
      amenities: ["parking"],
      furnished: true,
      bbox: { west: 2.3, south: 6.33, east: 2.45, north: 6.4 },
      sort: "relevance",
      page: 1,
    });
  });

  it("exige une position pour trier par proximité", () => {
    expect(listingQuerySchema.safeParse({ sort: "distance" }).success).toBe(false);
    expect(listingQuerySchema.safeParse({ sort: "distance", lat: "6.36", lng: "2.39" }).success).toBe(true);
  });

  it("n'accepte que les vidéos YouTube ou Vimeo", () => {
    expect(videoLinkSchema.safeParse({ url: "https://www.youtube.com/watch?v=abc" }).success).toBe(true);
    expect(videoLinkSchema.safeParse({ url: "https://exemple.com/video.mp4" }).success).toBe(false);
  });
});
