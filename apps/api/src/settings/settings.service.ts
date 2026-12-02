import { Inject, Injectable } from "@nestjs/common";
import { DEFAULT_SETTINGS, type SettingKey } from "@immobile/shared";
import { DATABASE, type Database } from "../database/database.module";
import { settings } from "../database/schema";

type SettingValue<K extends SettingKey> = (typeof DEFAULT_SETTINGS)[K] extends readonly number[]
  ? number[]
  : (typeof DEFAULT_SETTINGS)[K] extends number
    ? number
    : (typeof DEFAULT_SETTINGS)[K];

const CACHE_MS = 60_000;

/**
 * Paramètres de la section 11.1, modifiables par l'administration sans développement.
 * Lus en base (table settings) avec un cache d'une minute ; valeur par défaut si absente ou invalide.
 */
@Injectable()
export class SettingsService {
  private cache: { values: Map<string, unknown>; loadedAt: number } | null = null;

  constructor(@Inject(DATABASE) private readonly db: Database) {}

  private async values(): Promise<Map<string, unknown>> {
    if (this.cache && Date.now() - this.cache.loadedAt < CACHE_MS) return this.cache.values;
    const rows = await this.db.select().from(settings);
    this.cache = { values: new Map(rows.map((row) => [row.key, row.value])), loadedAt: Date.now() };
    return this.cache.values;
  }

  async get<K extends SettingKey>(key: K): Promise<SettingValue<K>> {
    const fallback = DEFAULT_SETTINGS[key];
    const stored = (await this.values()).get(key);
    const sameShape = Array.isArray(fallback) ? Array.isArray(stored) : typeof stored === typeof fallback;
    return (sameShape ? stored : fallback) as SettingValue<K>;
  }

  /** Après une modification par l'administration. */
  invalidate() {
    this.cache = null;
  }
}
