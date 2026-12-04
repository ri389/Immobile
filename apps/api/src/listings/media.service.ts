import { randomUUID } from "node:crypto";
import { HttpStatus, Inject, Injectable } from "@nestjs/common";
import type { MediaDto } from "@immobile/shared";
import { and, asc, count, eq, inArray, isNull, max } from "drizzle-orm";
import sharp, { type Metadata } from "sharp";
import { apiError } from "../common/api-error";
import { DATABASE, type Database } from "../database/database.module";
import { listings, media, ownershipProofs } from "../database/schema";
import { SettingsService } from "../settings/settings.service";
import { StorageService } from "../storage/storage.service";
import { ListingReadService, type ListingRow } from "./listing-read.service";
import { EDITABLE_STATUSES, PUBLISHED_LIKE } from "./listing-rules";

/** Variantes servies (section 7.6) : 320, 800 et 1 600 px de large, en WebP. */
export const IMAGE_WIDTHS = [320, 800, 1600] as const;
const ACCEPTED_FORMATS = new Set(["jpeg", "png", "webp", "heif"]);
const MAX_PLANS = 5;
const PROOF_MAX_BYTES = 10 * 1024 * 1024;
/** Luminosité moyenne (0-255) en dessous de laquelle la photo est jugée trop sombre. */
const DARK_THRESHOLD = 45;
/** Statuts où l'annonce n'a pas encore été soumise (ou doit l'être à nouveau) : photos libres. */
const DRAFT_STATUSES: readonly string[] = ["draft", "refused"];

export interface UploadedFile {
  buffer: Buffer;
  size: number;
  mimetype: string;
  originalname: string;
}

/**
 * Empreinte perceptuelle « dHash » sur 64 bits : deux photos identiques ou recadrées/compressées
 * ont des empreintes proches (distance de Hamming faible).
 */
export async function perceptualHash(image: Buffer): Promise<bigint> {
  const pixels = await sharp(image).rotate().greyscale().resize(9, 8, { fit: "fill" }).raw().toBuffer();
  let hash = 0n;
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      hash = (hash << 1n) | (pixels[y * 9 + x]! > pixels[y * 9 + x + 1]! ? 1n : 0n);
    }
  }
  // Stockage dans un bigint PostgreSQL signé.
  return BigInt.asIntN(64, hash);
}

/**
 * Ré-encodage complet en WebP aux largeurs servies : les métadonnées (dont la position GPS)
 * disparaissent, et un contenu piégé ne survit pas au décodage. Partagé avec le script de démonstration.
 */
export async function encodeVariants(image: Buffer): Promise<Map<number, Buffer>> {
  const source = sharp(image, { failOn: "error" }).rotate();
  const outputs = new Map<number, Buffer>();
  for (const width of IMAGE_WIDTHS) {
    outputs.set(
      width,
      await source.clone().resize({ width, height: width, fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toBuffer(),
    );
  }
  return outputs;
}

/** Photos, plans, lien vidéo et justificatifs d'une annonce (M6). */
@Injectable()
export class MediaService {
  constructor(
    @Inject(DATABASE) private readonly db: Database,
    private readonly storage: StorageService,
    private readonly settings: SettingsService,
    private readonly read: ListingReadService,
  ) {}

  private async editable(userId: string, listingId: string): Promise<ListingRow> {
    const row = await this.read.findById(listingId);
    if (!row || row.sellerId !== userId || row.deletedAt) {
      throw apiError(HttpStatus.NOT_FOUND, "listing_not_found", "Annonce introuvable.");
    }
    if (!EDITABLE_STATUSES.includes(row.status)) {
      throw apiError(HttpStatus.CONFLICT, "listing_not_editable", "Cette annonce n'est plus modifiable.");
    }
    return row;
  }

  private async list(propertyId: string): Promise<MediaDto[]> {
    const grouped = await this.read.mediaFor([propertyId]);
    return (grouped.get(propertyId) ?? []).map((row) => this.read.toMediaDto(row));
  }

  private async coverId(propertyId: string): Promise<string | null> {
    const [cover] = await this.db
      .select({ id: media.id })
      .from(media)
      .where(and(eq(media.propertyId, propertyId), eq(media.kind, "photo"), isNull(media.deletedAt)))
      .orderBy(asc(media.position), asc(media.createdAt))
      .limit(1);
    return cover?.id ?? null;
  }

  /** RG-ANN-02 : changer la photo principale d'une annonce en ligne la renvoie en modération. */
  private async remoderateIfCoverChanged(row: ListingRow, previousCover: string | null) {
    if (!PUBLISHED_LIKE.includes(row.status)) return;
    if ((await this.coverId(row.propertyId)) === previousCover) return;
    await this.db
      .update(listings)
      .set({
        status: "pending",
        statusChangedAt: new Date(),
        reviewFlags: [...new Set([...row.reviewFlags, "critical_change"])],
      })
      .where(eq(listings.id, row.id));
  }

  /** Envoi d'une photo ou d'un plan : contrôle du vrai format, ré-encodage, variantes, sans EXIF. */
  async uploadImage(userId: string, listingId: string, file: UploadedFile | undefined, kind: "photo" | "plan") {
    const row = await this.editable(userId, listingId);
    if (!file) throw apiError(HttpStatus.BAD_REQUEST, "file_required", "Aucun fichier reçu.");
    const maxBytes = await this.settings.get("listing.photo.maxUploadBytes");
    if (file.size > maxBytes) {
      throw apiError(HttpStatus.PAYLOAD_TOO_LARGE, "file_too_large", `Le fichier dépasse ${Math.round(maxBytes / 1024 / 1024)} Mo.`);
    }

    // Le format est lu dans le contenu du fichier, jamais dans son nom ou son type déclaré.
    let metadata: Metadata;
    try {
      metadata = await sharp(file.buffer, { failOn: "error" }).metadata();
    } catch {
      throw apiError(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "invalid_image", "Ce fichier n'est pas une image lisible. Réessayez avec une autre photo.");
    }
    if (!metadata.format || !ACCEPTED_FORMATS.has(metadata.format)) {
      throw apiError(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "unsupported_format", "Formats acceptés : JPEG, PNG, WebP.");
    }

    const limit = kind === "photo" ? await this.settings.get("listing.photos.max") : MAX_PLANS;
    const [{ existing }] = await this.db
      .select({ existing: count() })
      .from(media)
      .where(and(eq(media.propertyId, row.propertyId), eq(media.kind, kind), isNull(media.deletedAt)));
    if (existing >= limit) {
      throw apiError(HttpStatus.CONFLICT, "media_limit_reached", `Vous avez atteint le maximum de ${limit} ${kind === "photo" ? "photos" : "plans"}.`, { limit });
    }

    const id = randomUUID();
    const variants: Record<string, string> = {};
    try {
      for (const [width, output] of await encodeVariants(file.buffer)) {
        const key = `listings/${row.propertyId}/${id}-${width}.webp`;
        await this.storage.putPublic(key, output);
        variants[String(width)] = key;
      }
    } catch {
      await Promise.all(Object.values(variants).map((key) => this.storage.deletePublic(key)));
      throw apiError(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "invalid_image", "Cette image n'a pas pu être traitée. Réessayez avec une autre photo.");
    }

    const warnings: string[] = [];
    if (kind === "photo") {
      const stats = await sharp(file.buffer).greyscale().stats();
      if ((stats.channels[0]?.mean ?? 255) < DARK_THRESHOLD) warnings.push("too_dark");
      if ((metadata.width ?? 0) < 800 && (metadata.height ?? 0) < 800) warnings.push("low_resolution");
    }

    const [{ last }] = await this.db
      .select({ last: max(media.position) })
      .from(media)
      .where(and(eq(media.propertyId, row.propertyId), isNull(media.deletedAt)));
    await this.db.insert(media).values({
      id,
      propertyId: row.propertyId,
      kind,
      storageKey: variants[String(IMAGE_WIDTHS[IMAGE_WIDTHS.length - 1])]!,
      variants,
      phash: kind === "photo" ? await perceptualHash(file.buffer) : null,
      position: (last ?? -1) + 1,
    });
    return { media: await this.list(row.propertyId), warnings };
  }

  /** Lien vidéo externe (un seul par bien, il remplace le précédent). */
  async setVideo(userId: string, listingId: string, url: string) {
    const row = await this.editable(userId, listingId);
    await this.db.transaction(async (tx) => {
      await tx
        .update(media)
        .set({ deletedAt: new Date() })
        .where(and(eq(media.propertyId, row.propertyId), eq(media.kind, "video_link"), isNull(media.deletedAt)));
      await tx.insert(media).values({ propertyId: row.propertyId, kind: "video_link", externalUrl: url, position: 1000 });
    });
    return this.list(row.propertyId);
  }

  private async ownedMedia(row: ListingRow, mediaId: string) {
    const [item] = await this.db
      .select()
      .from(media)
      .where(and(eq(media.id, mediaId), eq(media.propertyId, row.propertyId), isNull(media.deletedAt)));
    if (!item) throw apiError(HttpStatus.NOT_FOUND, "media_not_found", "Média introuvable.");
    return item;
  }

  async remove(userId: string, listingId: string, mediaId: string) {
    const row = await this.editable(userId, listingId);
    const item = await this.ownedMedia(row, mediaId);
    // Une annonce soumise ou en ligne garde toujours le minimum de photos exigé à la soumission.
    if (item.kind === "photo" && !DRAFT_STATUSES.includes(row.status)) {
      const minPhotos = await this.settings.get("listing.photos.min");
      const [{ photos }] = await this.db
        .select({ photos: count() })
        .from(media)
        .where(and(eq(media.propertyId, row.propertyId), eq(media.kind, "photo"), isNull(media.deletedAt)));
      if (photos <= minPhotos) {
        throw apiError(HttpStatus.CONFLICT, "min_photos_required", `Une annonce soumise ou en ligne doit garder au moins ${minPhotos} photos.`, {
          min: minPhotos,
        });
      }
    }
    const previousCover = await this.coverId(row.propertyId);
    await this.db.update(media).set({ deletedAt: new Date() }).where(eq(media.id, item.id));
    for (const key of Object.values((item.variants ?? {}) as Record<string, string>)) await this.storage.deletePublic(key);
    await this.remoderateIfCoverChanged(row, previousCover);
    return this.list(row.propertyId);
  }

  /** Nouvel ordre des photos (glisser-déposer) ; la première devient la couverture. */
  async reorder(userId: string, listingId: string, mediaIds: string[]) {
    const row = await this.editable(userId, listingId);
    const current = await this.db
      .select({ id: media.id })
      .from(media)
      .where(and(eq(media.propertyId, row.propertyId), inArray(media.kind, ["photo", "plan"]), isNull(media.deletedAt)));
    const known = new Set(current.map((item) => item.id));
    if (mediaIds.length !== known.size || mediaIds.some((id) => !known.has(id)) || new Set(mediaIds).size !== mediaIds.length) {
      throw apiError(HttpStatus.BAD_REQUEST, "invalid_order", "Indiquez chaque photo et plan de l'annonce une seule fois.");
    }
    const previousCover = await this.coverId(row.propertyId);
    await this.db.transaction(async (tx) => {
      for (const [position, id] of mediaIds.entries()) {
        await tx.update(media).set({ position }).where(eq(media.id, id));
      }
    });
    await this.remoderateIfCoverChanged(row, previousCover);
    return this.list(row.propertyId);
  }

  async setAlt(userId: string, listingId: string, mediaId: string, alt: { altFr?: string | null; altEn?: string | null }) {
    const row = await this.editable(userId, listingId);
    await this.ownedMedia(row, mediaId);
    await this.db.update(media).set(alt).where(eq(media.id, mediaId));
    return this.list(row.propertyId);
  }

  // ---------------------------------------------------------------- Justificatifs (étape 6)

  /** Justificatif du droit de proposer le bien : stockage privé, jamais publié (section 7.6). */
  async uploadProof(userId: string, listingId: string, file: UploadedFile | undefined, docType: string) {
    const row = await this.editable(userId, listingId);
    if (!file) throw apiError(HttpStatus.BAD_REQUEST, "file_required", "Aucun fichier reçu.");
    if (file.size > PROOF_MAX_BYTES) throw apiError(HttpStatus.PAYLOAD_TOO_LARGE, "file_too_large", "Le fichier dépasse 10 Mo.");

    let data: Buffer;
    let extension: "pdf" | "jpg";
    if (file.buffer.subarray(0, 5).toString("latin1") === "%PDF-") {
      data = file.buffer;
      extension = "pdf";
    } else {
      try {
        const metadata = await sharp(file.buffer, { failOn: "error" }).metadata();
        if (!metadata.format || !["jpeg", "png"].includes(metadata.format)) throw new Error("format");
        // Ré-encodage en JPEG : neutralise un éventuel contenu piégé et retire les métadonnées.
        data = await sharp(file.buffer).rotate().jpeg({ quality: 85 }).toBuffer();
        extension = "jpg";
      } catch {
        throw apiError(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "unsupported_format", "Formats acceptés : PDF, JPEG, PNG.");
      }
    }
    const key = `proofs/${row.propertyId}/${randomUUID()}.${extension}`;
    await this.storage.putPrivate(key, data);
    await this.db.insert(ownershipProofs).values({
      propertyId: row.propertyId,
      docType: docType as typeof ownershipProofs.$inferInsert.docType,
      storageKey: key,
    });
    return this.proofs(userId, listingId);
  }

  /** Justificatifs déposés : le vendeur voit leur état, pas de lien vers le fichier. */
  async proofs(userId: string, listingId: string) {
    const row = await this.read.findById(listingId);
    if (!row || row.sellerId !== userId || row.deletedAt) {
      throw apiError(HttpStatus.NOT_FOUND, "listing_not_found", "Annonce introuvable.");
    }
    const rows = await this.db
      .select({ id: ownershipProofs.id, docType: ownershipProofs.docType, status: ownershipProofs.status, createdAt: ownershipProofs.createdAt })
      .from(ownershipProofs)
      .where(eq(ownershipProofs.propertyId, row.propertyId))
      .orderBy(asc(ownershipProofs.createdAt));
    return rows.map((proof) => ({ ...proof, createdAt: proof.createdAt.toISOString() }));
  }

  async removeProof(userId: string, listingId: string, proofId: string) {
    const row = await this.editable(userId, listingId);
    const [proof] = await this.db
      .select()
      .from(ownershipProofs)
      .where(and(eq(ownershipProofs.id, proofId), eq(ownershipProofs.propertyId, row.propertyId)));
    if (!proof) throw apiError(HttpStatus.NOT_FOUND, "proof_not_found", "Justificatif introuvable.");
    if (proof.status !== "pending") {
      throw apiError(HttpStatus.CONFLICT, "proof_reviewed", "Un justificatif déjà examiné ne peut plus être retiré.");
    }
    await this.db.delete(ownershipProofs).where(eq(ownershipProofs.id, proof.id));
    await this.storage.deletePrivate(proof.storageKey);
    return this.proofs(userId, listingId);
  }
}
