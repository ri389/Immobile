#!/usr/bin/env node
/**
 * Tests privés : publie Immobile sur une adresse HTTPS temporaire via Cloudflare Tunnel.
 *
 *   pnpm tunnel
 *
 * 1. ouvre un tunnel Cloudflare « rapide » (gratuit, sans compte) et récupère son adresse ;
 * 2. compile une version de production à part (site sur le port 3100, API sur le port 4100),
 *    sans toucher au serveur de développement ni à ses dossiers ;
 * 3. lance l'API et le site ; le site relaie /api et /media : une seule adresse publique ;
 * 4. protège tout le site par un mot de passe (identifiant libre).
 *
 * Réglages dans .env.tunnel à la racine (créé au premier lancement, jamais versionné).
 * La base et les e-mails (Brevo) sont ceux de apps/api/.env. Ctrl+C arrête tout.
 */
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createServer } from "node:net";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const API_DIR = join(ROOT, "apps", "api");
const WEB_DIR = join(ROOT, "apps", "web");
const WEB_PORT = 3100;
const API_PORT = 4100;
const CONFIG_FILE = join(ROOT, ".env.tunnel");
const isWindows = process.platform === "win32";

const children = [];
let stopping = false;

function log(message) {
  console.log(`\x1b[33m[tunnel]\x1b[0m ${message}`);
}

function fail(message) {
  console.error(`\x1b[31m[tunnel] ${message}\x1b[0m`);
  stop(1);
}

function parseEnvFile(file) {
  if (!existsSync(file)) return {};
  const values = {};
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (match) values[match[1]] = match[2].replace(/^["']|["']$/g, "");
  }
  return values;
}

/** Réglages du tunnel : secret de session et mot de passe générés une fois, puis conservés. */
function tunnelConfig() {
  const config = parseEnvFile(CONFIG_FILE);
  let changed = false;
  if (!config.AUTH_SECRET) {
    config.AUTH_SECRET = randomBytes(48).toString("base64url");
    changed = true;
  }
  if (!config.SITE_PASSWORD) {
    config.SITE_PASSWORD = randomBytes(9).toString("base64url");
    changed = true;
  }
  if (changed) {
    writeFileSync(
      CONFIG_FILE,
      [
        "# Réglages de « pnpm tunnel » (tests privés). Ne pas versionner.",
        "# Secret de signature des sessions : le changer déconnecte tout le monde.",
        `AUTH_SECRET=${config.AUTH_SECRET}`,
        "# Mot de passe demandé à l'ouverture du site (identifiant : n'importe lequel).",
        `SITE_PASSWORD=${config.SITE_PASSWORD}`,
        "",
      ].join("\n"),
    );
  }
  return config;
}

function run(label, command, args, options = {}) {
  log(label);
  const result = spawnSync(command, args, { stdio: "inherit", shell: isWindows, ...options });
  if (result.status !== 0) fail(`Échec : ${label}`);
}

function start(label, command, args, options = {}) {
  const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"], shell: isWindows, ...options });
  const prefix = `\x1b[36m[${label}]\x1b[0m `;
  const forward = (stream, target) =>
    stream.on("data", (chunk) => {
      for (const line of chunk.toString().split(/\r?\n/)) if (line.trim()) target.write(prefix + line + "\n");
    });
  forward(child.stdout, process.stdout);
  forward(child.stderr, process.stderr);
  child.on("exit", (code) => {
    if (!stopping) fail(`${label} s'est arrêté (code ${code}).`);
  });
  children.push(child);
  return child;
}

function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (child.exitCode !== null) continue;
    // Sous Windows, le processus lancé via le shell a des enfants : on arrête tout l'arbre.
    if (isWindows) spawnSync("taskkill", ["/pid", String(child.pid), "/t", "/f"], { stdio: "ignore" });
    else child.kill("SIGTERM");
  }
  process.exit(code);
}
process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));

/** cloudflared : dans le PATH, sinon à l'emplacement d'installation de winget (terminal pas encore rouvert). */
function cloudflaredPath() {
  const installed = "C:/Program Files (x86)/cloudflared/cloudflared.exe";
  return isWindows && existsSync(installed) ? installed : "cloudflared";
}

/** Ouvre le tunnel et attend son adresse publique (https://….trycloudflare.com). */
function openTunnel() {
  return new Promise((resolveUrl, reject) => {
    const child = spawn(cloudflaredPath(), ["tunnel", "--no-autoupdate", "--url", `http://localhost:${WEB_PORT}`], {
      stdio: ["ignore", "pipe", "pipe"],
    });
    child.on("error", () =>
      reject(
        new Error(
          "cloudflared est introuvable. Installez-le : winget install --id Cloudflare.cloudflared (puis rouvrez le terminal).",
        ),
      ),
    );
    const timer = setTimeout(() => reject(new Error("Le tunnel n'a pas donné d'adresse en 60 secondes.")), 60_000);
    const watch = (chunk) => {
      const url = chunk.toString().match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/)?.[0];
      if (url) {
        clearTimeout(timer);
        resolveUrl(url);
      }
    };
    child.stdout.on("data", watch);
    child.stderr.on("data", watch);
    child.on("exit", (code) => {
      if (!stopping) fail(`Le tunnel s'est fermé (code ${code}).`);
    });
    children.push(child);
  });
}

/** Vrai si le port est libre (rien n'écoute déjà dessus). */
function portIsFree(port) {
  return new Promise((done) => {
    const probe = createServer()
      .once("error", () => done(false))
      .once("listening", () => probe.close(() => done(true)))
      .listen(port);
  });
}

/** Attend que l'API réponde (60 s au plus). */
async function waitForApi() {
  log("Démarrage de l'API…");
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      const response = await fetch(`http://localhost:${API_PORT}/api/v1/health`);
      if (response.ok) return;
    } catch {
      // pas encore prête
    }
    await new Promise((done) => setTimeout(done, 1000));
  }
  fail("L'API ne répond pas après 60 secondes (voir les messages [api] ci-dessus).");
}

async function main() {
  for (const port of [WEB_PORT, API_PORT]) {
    if (!(await portIsFree(port))) {
      fail(`Le port ${port} est déjà occupé : un autre « pnpm tunnel » tourne sans doute encore. Arrêtez-le (Ctrl+C) puis relancez.`);
    }
  }
  const apiEnv = parseEnvFile(join(API_DIR, ".env"));
  if (!apiEnv.DATABASE_URL) fail("DATABASE_URL manque dans apps/api/.env.");
  if (apiEnv.MAIL_TRANSPORT !== "brevo" || !apiEnv.BREVO_API_KEY) {
    fail("Les e-mails doivent passer par Brevo : MAIL_TRANSPORT=brevo et BREVO_API_KEY dans apps/api/.env.");
  }
  const config = tunnelConfig();

  log("Ouverture du tunnel Cloudflare…");
  const url = await openTunnel().catch((error) => fail(error.message));
  log(`Adresse publique : ${url}`);

  const apiProcessEnv = {
    ...process.env,
    ...apiEnv,
    NODE_ENV: "production",
    PORT: String(API_PORT),
    AUTH_SECRET: config.AUTH_SECRET,
    WEB_ORIGIN: url,
    API_PUBLIC_URL: `${url}/api/v1`,
    PUBLIC_MEDIA_URL: `${url}/media`,
    TRUST_PROXY: "loopback",
    SWAGGER_ENABLED: "false",
    COOKIE_DOMAIN: "",
  };
  const webEnv = {
    ...process.env,
    NODE_ENV: "production",
    NEXT_DIST_DIR: ".next-tunnel",
    NEXT_PUBLIC_API_URL: "/api/v1",
    NEXT_PUBLIC_SITE_URL: url,
    API_INTERNAL_URL: `http://localhost:${API_PORT}/api/v1`,
    API_PROXY_TARGET: `http://localhost:${API_PORT}`,
    SITE_PASSWORD: config.SITE_PASSWORD,
  };

  run("Compilation du paquet partagé…", "pnpm", ["--filter", "@immobile/shared", "build"], { cwd: ROOT });
  run("Mise à jour de la base (migrations)…", "pnpm", ["--filter", "@immobile/api", "db:migrate"], { cwd: ROOT });
  run("Compilation de l'API…", "npx", ["tsc", "-p", "tsconfig.build.json", "--outDir", "dist-tunnel", "--incremental", "false"], {
    cwd: API_DIR,
  });
  // Les données mises en cache par la compilation précédente contiennent l'ancienne adresse du
  // tunnel (liens des photos) : on repart d'un cache vide à chaque lancement.
  rmSync(join(WEB_DIR, ".next-tunnel", "cache", "fetch-cache"), { recursive: true, force: true });
  // L'API doit tourner pendant la compilation du site : les pages préparées à l'avance (accueil,
  // annonces mises en avant) lisent leurs données auprès d'elle.
  start("api", "node", ["dist-tunnel/main.js"], { cwd: API_DIR, env: apiProcessEnv });
  await waitForApi();
  run("Compilation du site (1 à 2 minutes)…", "pnpm", ["--filter", "@immobile/web", "build"], { cwd: ROOT, env: webEnv });

  start("site", "npx", ["next", "start", "--port", String(WEB_PORT)], { cwd: WEB_DIR, env: webEnv });

  setTimeout(() => {
    console.log("");
    log("\x1b[32mImmobile est en ligne pour les tests privés.\x1b[0m");
    log(`  Adresse      : ${url}`);
    log("  Identifiant  : n'importe lequel (ex. testeur)");
    log(`  Mot de passe : ${config.SITE_PASSWORD}`);
    log("  L'adresse change à chaque lancement. Ctrl+C pour tout arrêter.");
    console.log("");
  }, 6000);
}

main().catch((error) => fail(error.message));
