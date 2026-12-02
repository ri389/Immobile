#!/usr/bin/env node
/**
 * Prépare la carte du site (section 7.7) : fond OpenStreetMap du Bénin au format PMTiles
 * et polices des libellés, servis comme fichiers statiques (aucun coût par affichage).
 *
 *   pnpm map:download              # extrait le Bénin depuis le dernier build Protomaps
 *   pnpm map:download --maxzoom=14 # fichier plus léger, moins de détails en zoom fort
 *
 * Résultat (non versionné) : apps/web/public/map/benin.pmtiles et apps/web/public/map/fonts/.
 * Données © OpenStreetMap contributors (ODbL), tuiles Protomaps.
 */
import { execFileSync } from "node:child_process";
import { createWriteStream, existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CACHE = join(ROOT, ".cache", "go-pmtiles");
const OUT = join(ROOT, "apps", "web", "public", "map");
const PMTILES_VERSION = "1.31.2";
/** Bénin, avec une marge : ouest, sud, est, nord. */
const BENIN_BBOX = "0.70,6.05,3.95,12.50";
const FONTS = ["Noto Sans Regular", "Noto Sans Medium", "Noto Sans Italic"];
/** Plages Unicode utiles au français et à l'anglais (latin, latin étendu, ponctuation). */
const GLYPH_RANGES = ["0-255", "256-511", "7680-7935", "8192-8447"];
const FONTS_URL = "https://protomaps.github.io/basemaps-assets/fonts";

const maxzoom = process.argv.find((arg) => arg.startsWith("--maxzoom="))?.split("=")[1] ?? "15";

async function download(url, file) {
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(`Téléchargement impossible (${response.status}) : ${url}`);
  mkdirSync(dirname(file), { recursive: true });
  await pipeline(Readable.fromWeb(response.body), createWriteStream(file));
}

/** Outil officiel go-pmtiles, téléchargé une fois pour la plateforme courante. */
async function pmtilesBinary() {
  const exe = join(CACHE, process.platform === "win32" ? "pmtiles.exe" : "pmtiles");
  if (existsSync(exe)) return exe;
  const arch = process.arch === "arm64" ? "arm64" : "x86_64";
  const asset = {
    win32: `go-pmtiles_${PMTILES_VERSION}_Windows_${arch}.zip`,
    linux: `go-pmtiles_${PMTILES_VERSION}_Linux_${arch}.tar.gz`,
    darwin: `go-pmtiles-${PMTILES_VERSION}_Darwin_${arch}.zip`,
  }[process.platform];
  if (!asset) throw new Error(`Plateforme non prise en charge : ${process.platform}`);
  const archive = join(CACHE, asset);
  console.log(`Téléchargement de go-pmtiles ${PMTILES_VERSION}…`);
  await download(`https://github.com/protomaps/go-pmtiles/releases/download/v${PMTILES_VERSION}/${asset}`, archive);
  // « tar » sait ouvrir zip et tar.gz sous Windows 10+, macOS et Linux.
  execFileSync("tar", ["-xf", archive, "-C", CACHE], { stdio: "inherit" });
  if (!existsSync(exe)) throw new Error(`Exécutable introuvable après extraction : ${readdirSync(CACHE).join(", ")}`);
  return exe;
}

async function latestBuild() {
  const response = await fetch("https://build-metadata.protomaps.dev/builds.json");
  const builds = await response.json();
  return builds.at(-1).key;
}

async function main() {
  const exe = await pmtilesBinary();
  const build = await latestBuild();
  const target = join(OUT, "benin.pmtiles");
  mkdirSync(OUT, { recursive: true });
  console.log(`Extraction du Bénin depuis ${build} (zoom 0 à ${maxzoom}), quelques minutes…`);
  execFileSync(
    exe,
    ["extract", `https://build.protomaps.com/${build}`, target, `--bbox=${BENIN_BBOX}`, `--maxzoom=${maxzoom}`],
    { stdio: "inherit" },
  );
  console.log(`Fond de carte : ${(statSync(target).size / 1024 / 1024).toFixed(1)} Mo`);

  console.log("Polices des libellés…");
  for (const font of FONTS) {
    for (const range of GLYPH_RANGES) {
      const file = join(OUT, "fonts", font, `${range}.pbf`);
      if (!existsSync(file)) await download(`${FONTS_URL}/${encodeURIComponent(font)}/${range}.pbf`, file);
    }
  }
  console.log(`Carte prête dans ${OUT}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
