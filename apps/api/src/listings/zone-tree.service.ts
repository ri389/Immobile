import { Inject, Injectable } from "@nestjs/common";
import type { ZoneRef } from "@immobile/shared";
import { DATABASE, type Database } from "../database/database.module";
import { zones } from "../database/schema";

interface ZoneNode extends ZoneRef {
  parentId: string | null;
  isActive: boolean;
}

const CACHE_MS = 5 * 60_000;
/** « Fidjrossè » → « fidjrosse », « Haie Vive » → « haie-vive » : le nom saisi retrouve le slug. */
export function toSlug(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Référentiel des zones gardé en mémoire (quelques milliers de lignes au plus) :
 * chemin département → quartier d'une annonce, et sous-zones d'une zone recherchée.
 */
@Injectable()
export class ZoneTreeService {
  private cache: { byId: Map<string, ZoneNode>; children: Map<string, string[]>; loadedAt: number } | null = null;

  constructor(@Inject(DATABASE) private readonly db: Database) {}

  private async tree() {
    if (this.cache && Date.now() - this.cache.loadedAt < CACHE_MS) return this.cache;
    const rows = await this.db
      .select({
        id: zones.id,
        parentId: zones.parentId,
        level: zones.level,
        slug: zones.slug,
        nameFr: zones.nameFr,
        nameEn: zones.nameEn,
        isActive: zones.isActive,
      })
      .from(zones);
    const byId = new Map(rows.map((row) => [row.id, row]));
    const children = new Map<string, string[]>();
    for (const row of rows) {
      if (!row.parentId) continue;
      children.set(row.parentId, [...(children.get(row.parentId) ?? []), row.id]);
    }
    this.cache = { byId, children, loadedAt: Date.now() };
    return this.cache;
  }

  private ref(node: ZoneNode): ZoneRef {
    return { id: node.id, slug: node.slug, level: node.level, nameFr: node.nameFr, nameEn: node.nameEn };
  }

  async get(id: string): Promise<ZoneRef | null> {
    const node = (await this.tree()).byId.get(id);
    return node ? this.ref(node) : null;
  }

  async isActive(id: string): Promise<boolean> {
    return (await this.tree()).byId.get(id)?.isActive ?? false;
  }

  /** Zones parentes puis la zone elle-même, de la plus large à la plus précise. */
  async path(id: string): Promise<ZoneRef[]> {
    const { byId } = await this.tree();
    const chain: ZoneRef[] = [];
    let current = byId.get(id);
    while (current && chain.length < 10) {
      chain.unshift(this.ref(current));
      current = current.parentId ? byId.get(current.parentId) : undefined;
    }
    return chain;
  }

  /** Commune de rattachement d'une zone (pour comparer les prix et contrôler l'épingle). */
  async commune(id: string): Promise<ZoneRef | null> {
    return (await this.path(id)).find((zone) => zone.level === "commune") ?? null;
  }

  /**
   * Identifiants de la zone demandée (par identifiant ou slug) et de toutes ses sous-zones.
   * Renvoie null si aucune zone ne correspond.
   */
  async expand(zone: string): Promise<string[] | null> {
    const { byId, children } = await this.tree();
    const roots = UUID.test(zone)
      ? byId.has(zone)
        ? [zone]
        : []
      : [...byId.values()].filter((node) => node.slug === toSlug(zone)).map((node) => node.id);
    if (roots.length === 0) return null;
    const result = new Set<string>();
    const queue = [...roots];
    while (queue.length) {
      const id = queue.pop()!;
      if (result.has(id)) continue;
      result.add(id);
      queue.push(...(children.get(id) ?? []));
    }
    return [...result];
  }
}
