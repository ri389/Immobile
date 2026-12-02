import type { Locale } from "@immobile/shared";
import { layers, namedFlavor, type Flavor } from "@protomaps/basemaps";
import type { StyleSpecification } from "maplibre-gl";

/**
 * Carte du site (section 7.7) : MapLibre + fond OpenStreetMap du Bénin au format PMTiles,
 * servi comme fichier statique (pnpm map:download). Aucun service tiers, aucun coût par affichage.
 */
export const TILES_PATH = process.env.NEXT_PUBLIC_MAP_TILES_URL ?? "/map/benin.pmtiles";
const FONTS_PATH = "/map/fonts/{fontstack}/{range}.pbf";
const WORKER_PATH = "/map/maplibre-gl-worker.mjs";

/** Le Bénin entier, pour la vue par défaut et les limites de navigation. */
export const BENIN_BOUNDS: [[number, number], [number, number]] = [
  [0.7, 6.05],
  [3.95, 12.5],
];

/** Couleurs « Terre de barre » appliquées au style clair de Protomaps. */
const TERRE_DE_BARRE: Flavor = {
  ...namedFlavor("light"),
  background: "#f6efe6",
  earth: "#f6efe6",
  water: "#c3dad6",
  park_a: "#e4ecd6",
  park_b: "#dce7cc",
  wood_a: "#dde6cf",
  wood_b: "#d6e1c6",
  scrub_a: "#e8ecd8",
  scrub_b: "#e3e8d1",
  sand: "#f3e6cf",
  beach: "#f3e3c6",
  buildings: "#ebdfd2",
  highway: "#f1c7a8",
  highway_casing_early: "#e0a985",
  highway_casing_late: "#e0a985",
  major: "#ffffff",
  major_casing_early: "#e6d6c8",
  major_casing_late: "#e6d6c8",
  minor_a: "#ffffff",
  minor_b: "#fbf7f1",
  boundaries: "#c9a58f",
  city_label: "#3a1d12",
  city_label_halo: "#fff8f1",
  subplace_label: "#7a5a4c",
  subplace_label_halo: "#fff8f1",
  roads_label_major: "#5a3b2e",
  roads_label_minor: "#7a5a4c",
};

export function mapStyle(locale: Locale): StyleSpecification {
  const origin = window.location.origin;
  const tiles = TILES_PATH.startsWith("http") ? TILES_PATH : `${origin}${TILES_PATH}`;
  return {
    version: 8,
    glyphs: `${origin}${FONTS_PATH}`,
    sources: {
      protomaps: {
        type: "vector",
        url: `pmtiles://${tiles}`,
        attribution: '© <a href="https://openstreetmap.org/copyright">OpenStreetMap</a>',
      },
    },
    // Aucune icône (pas de jeu d'icônes à servir) : on retire « icon-image » des couches qui en ont.
    layers: layers("protomaps", TERRE_DE_BARRE, { lang: locale }).map((layer) => {
      if (layer.type !== "symbol" || !layer.layout || !("icon-image" in layer.layout)) return layer;
      const layout = { ...layer.layout };
      delete layout["icon-image"];
      return { ...layer, layout };
    }),
  };
}

let protocolReady: Promise<void> | null = null;

/** Charge MapLibre et le protocole « pmtiles:// » une seule fois, uniquement dans le navigateur. */
export async function loadMapLibre() {
  const [maplibre, { Protocol }] = await Promise.all([import("maplibre-gl"), import("pmtiles")]);
  protocolReady ??= Promise.resolve().then(() => {
    // Worker servi par le site (scripts/copy-map-worker.mjs) : Next.js ne le livre pas lui-même.
    maplibre.setWorkerUrl(`${window.location.origin}${WORKER_PATH}`);
    maplibre.addProtocol("pmtiles", new Protocol().tile);
  });
  await protocolReady;
  return maplibre;
}

/** Le fond de carte a-t-il été téléchargé (pnpm map:download) ? Sinon, la liste reste seule. */
export async function tilesAvailable(): Promise<boolean> {
  try {
    const response = await fetch(TILES_PATH, { method: "HEAD" });
    return response.ok;
  } catch {
    return false;
  }
}

/** Connexion lente ou économie de données : la carte interactive se charge au toucher (M7). */
export function prefersLightMap(): boolean {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return Boolean(connection?.saveData || connection?.effectiveType === "slow-2g" || connection?.effectiveType === "2g");
}
