import { createHmac, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import { Inject, Injectable } from "@nestjs/common";
import { authSecret, ENV, type Env } from "../config/env";

/** Clés générées par l'API : minuscules, chiffres, tirets, points et barres obliques, sans « .. ». */
const SAFE_KEY = /^[a-z0-9][a-z0-9/_.-]*$/;

export function assertSafeKey(key: string) {
  if (!SAFE_KEY.test(key) || key.includes("..") || key.includes("//")) {
    throw new Error(`Clé de stockage refusée : ${key}`);
  }
}

/**
 * Stockage des fichiers (section 15 : stockage objet compatible S3).
 * - espace public : photos et plans des annonces, servis tels quels ;
 * - espace privé : justificatifs, jamais exposés, lisibles par lien signé de 5 minutes.
 *
 * Implémentation locale (dossier STORAGE_DIR) pour le développement. En production,
 * une implémentation S3 / Cloudflare R2 prendra la même forme.
 */
@Injectable()
export class StorageService {
  private readonly root: string;

  constructor(@Inject(ENV) private readonly env: Env) {
    this.root = resolve(env.STORAGE_DIR);
  }

  /** Dossier servi sous /media en développement. */
  get publicDir() {
    return resolve(this.root, "public");
  }

  private path(space: "public" | "private", key: string) {
    assertSafeKey(key);
    const base = resolve(this.root, space);
    const full = resolve(base, key);
    if (!full.startsWith(base + sep)) throw new Error(`Clé de stockage refusée : ${key}`);
    return full;
  }

  private async write(space: "public" | "private", key: string, data: Buffer) {
    const full = this.path(space, key);
    await mkdir(dirname(full), { recursive: true });
    await writeFile(full, data);
  }

  putPublic(key: string, data: Buffer) {
    return this.write("public", key, data);
  }

  putPrivate(key: string, data: Buffer) {
    return this.write("private", key, data);
  }

  async deletePublic(key: string) {
    await rm(this.path("public", key), { force: true });
  }

  async deletePrivate(key: string) {
    await rm(this.path("private", key), { force: true });
  }

  readPrivate(key: string): Promise<Buffer> {
    return readFile(this.path("private", key));
  }

  publicUrl(key: string): string {
    assertSafeKey(key);
    return `${this.env.PUBLIC_MEDIA_URL.replace(/\/$/, "")}/${key}`;
  }

  private signature(key: string, expires: number) {
    return createHmac("sha256", authSecret(this.env)).update(`private:${key}:${expires}`).digest("base64url");
  }

  /** Lien de lecture d'un fichier privé, valable `ttlSeconds` (5 minutes par défaut, section 7.6). */
  signedPrivateUrl(key: string, ttlSeconds = 300): string {
    assertSafeKey(key);
    const expires = Math.floor(Date.now() / 1000) + ttlSeconds;
    const query = new URLSearchParams({ key, expires: String(expires), sig: this.signature(key, expires) });
    return `${this.env.API_PUBLIC_URL.replace(/\/$/, "")}/files/private?${query}`;
  }

  verifySignedUrl(key: string, expires: number, sig: string): boolean {
    if (!SAFE_KEY.test(key) || !Number.isInteger(expires) || expires < Date.now() / 1000) return false;
    const expected = Buffer.from(this.signature(key, expires));
    const given = Buffer.from(sig);
    return expected.length === given.length && timingSafeEqual(expected, given);
  }
}
