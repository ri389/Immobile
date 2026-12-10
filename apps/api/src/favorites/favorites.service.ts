import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import type { ListingCard } from "@immobile/shared";
import { and, count, desc, eq, isNull } from "drizzle-orm";
import { apiError } from "../common/api-error";
import { DATABASE, type Database } from "../database/database.module";
import {
  favorites,
  listingEvents,
  listings,
  properties,
} from "../database/schema";
import {
  ListingReadService,
  publicVisibility,
  type ListingRow,
} from "../listings/listing-read.service";
import { SettingsService } from "../settings/settings.service";

/** Favoris (M8) : un client enregistre des annonces pour les retrouver plus tard. */
@Injectable()
export class FavoritesService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly read: ListingReadService,
    private readonly settings: SettingsService,
  ) {}

  /** Identifiants des annonces enregistrées : état du bouton « Enregistrer » sur les fiches. */
  async ids(userId: string): Promise<string[]> {
    const rows = await this.db
      .select({ id: favorites.listingId })
      .from(favorites)
      .where(eq(favorites.userId, userId));
    return rows.map((row) => row.id);
  }

  /**
   * Annonces enregistrées, les plus récentes d'abord. Un favori suit l'annonce même expirée ou louée
   * (RG-FAV-01) : seules les annonces supprimées disparaissent de la liste.
   */
  async list(userId: string): Promise<ListingCard[]> {
    const rows = await this.read
      .baseQuery()
      .innerJoin(
        favorites,
        and(eq(favorites.listingId, listings.id), eq(favorites.userId, userId)),
      )
      .where(and(isNull(listings.deletedAt), isNull(properties.deletedAt)))
      .orderBy(desc(favorites.createdAt));
    return this.read.toCards(rows as ListingRow[]);
  }

  /** Enregistrer une annonce visible publiquement ; sans effet si elle l'est déjà. */
  async add(userId: string, listingId: string): Promise<{ saved: true }> {
    const [listing] = await this.read
      .baseQuery()
      .where(and(eq(listings.id, listingId), publicVisibility()))
      .limit(1);
    if (!listing)
      throw apiError(
        HttpStatus.NOT_FOUND,
        "LISTING_NOT_FOUND",
        "Annonce introuvable.",
      );
    if (listing.sellerId === userId) {
      throw apiError(
        HttpStatus.UNPROCESSABLE_ENTITY,
        "FAVORITE_OWN_LISTING",
        "Vous ne pouvez pas enregistrer votre propre annonce.",
      );
    }

    const max = await this.settings.get("favorites.max");
    await this.db.transaction(async (tx) => {
      const [existing] = await tx
        .select({ id: favorites.listingId })
        .from(favorites)
        .where(
          and(eq(favorites.userId, userId), eq(favorites.listingId, listingId)),
        );
      if (existing) return;
      const [{ total }] = await tx
        .select({ total: count() })
        .from(favorites)
        .where(eq(favorites.userId, userId));
      if (total >= max) {
        throw apiError(
          HttpStatus.UNPROCESSABLE_ENTITY,
          "FAVORITES_LIMIT",
          `Vous avez déjà ${max} annonces enregistrées.`,
          { max },
        );
      }
      const inserted = await tx
        .insert(favorites)
        .values({ userId, listingId })
        .onConflictDoNothing()
        .returning();
      if (inserted.length > 0)
        await tx.insert(listingEvents).values({ listingId, kind: "favorite" });
    });
    return { saved: true };
  }

  async remove(userId: string, listingId: string): Promise<{ saved: false }> {
    await this.db
      .delete(favorites)
      .where(
        and(eq(favorites.userId, userId), eq(favorites.listingId, listingId)),
      );
    return { saved: false };
  }
}
