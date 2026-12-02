#!/usr/bin/env node
/**
 * MapLibre 6 décode les tuiles dans un worker chargé depuis un fichier séparé
 * (maplibre-gl-worker.mjs). Next.js ne le copie pas avec le reste du code : on le sert
 * nous-mêmes depuis /map/, à la version exacte installée. Lancé avant `dev` et `build`.
 */
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(join(root, "package.json"));
const source = join(dirname(require.resolve("maplibre-gl/package.json")), "dist", "maplibre-gl-worker.mjs");
const target = join(root, "public", "map", "maplibre-gl-worker.mjs");
mkdirSync(dirname(target), { recursive: true });
copyFileSync(source, target);
