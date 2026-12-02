"use client";

import type { ListingDraftInput, MediaDto, SellerListing, SellerType, Zone } from "@immobile/shared";
import { API_URL, apiRequest } from "./api";
import { authedRequest } from "./session";

/** Appels de l'espace vendeur (M5, M6) : la session est renouvelée automatiquement si besoin. */

export interface SellerProfile {
  sellerType: SellerType;
  businessName: string | null;
  verificationLevel: number;
  activeListings: number;
  maxActiveListings: number;
}

export type SellerAction = "suspend" | "resume" | "under-offer" | "available" | "close" | "archive" | "confirm";

export interface OwnershipProof {
  id: string;
  docType: string;
  status: "pending" | "approved" | "rejected";
  createdAt: string;
}

export const sellerApi = {
  profile: () => authedRequest<SellerProfile>("GET", "/seller/profile"),
  activate: (sellerType: SellerType, businessName?: string) =>
    authedRequest<SellerProfile>("POST", "/seller/activate", { sellerType, businessName }),
  listings: () => authedRequest<SellerListing[]>("GET", "/seller/listings"),
  listing: (id: string) => authedRequest<SellerListing>("GET", `/seller/listings/${id}`),
  create: (transaction: "rent" | "sale", typeCode: string) =>
    authedRequest<SellerListing>("POST", "/seller/listings", { transaction, typeCode }),
  update: (id: string, input: ListingDraftInput) => authedRequest<SellerListing>("PATCH", `/seller/listings/${id}`, input),
  remove: (id: string) => authedRequest<void>("DELETE", `/seller/listings/${id}`),
  submit: (id: string) => authedRequest<SellerListing>("POST", `/seller/listings/${id}/submit`),
  relist: (id: string) => authedRequest<SellerListing>("POST", `/seller/listings/${id}/relist`),
  action: (id: string, action: SellerAction) => authedRequest<SellerListing>("POST", `/seller/listings/${id}/${action}`),
  uploadPhoto: (id: string, file: Blob, name: string) => {
    const form = new FormData();
    form.append("file", file, name);
    return authedRequest<{ media: MediaDto[]; warnings: string[] }>("POST", `/seller/listings/${id}/photos`, form);
  },
  removeMedia: (id: string, mediaId: string) => authedRequest<MediaDto[]>("DELETE", `/seller/listings/${id}/media/${mediaId}`),
  reorder: (id: string, mediaIds: string[]) => authedRequest<MediaDto[]>("PUT", `/seller/listings/${id}/media/order`, { mediaIds }),
  setVideo: (id: string, url: string) => authedRequest<MediaDto[]>("PUT", `/seller/listings/${id}/video`, { url }),
  proofs: (id: string) => authedRequest<OwnershipProof[]>("GET", `/seller/listings/${id}/proofs`),
  uploadProof: (id: string, file: File, docType: string) => {
    const form = new FormData();
    form.append("docType", docType);
    form.append("file", file, file.name);
    return authedRequest<OwnershipProof[]>("POST", `/seller/listings/${id}/proofs`, form);
  },
  removeProof: (id: string, proofId: string) => authedRequest<OwnershipProof[]>("DELETE", `/seller/listings/${id}/proofs/${proofId}`),
};

export interface Labeled {
  code: string;
  labelFr: string;
  labelEn: string;
}

/** Types de biens et équipements, libellés par l'API (publics, sans session). */
export async function fetchReference() {
  const [types, amenities] = await Promise.all([
    apiRequest<(Labeled & { category: string })[]>("GET", "/property-types"),
    apiRequest<Labeled[]>("GET", "/amenities"),
  ]);
  return { types: types.ok ? types.data : [], amenities: amenities.ok ? amenities.data : [] };
}

/** Suggestions de zones (communes, arrondissements, quartiers) pour l'étape « Localisation ». */
export async function searchZones(q: string): Promise<Zone[]> {
  try {
    const response = await fetch(`${API_URL}/zones?q=${encodeURIComponent(q)}&limit=8`, { headers: { accept: "application/json" } });
    return response.ok ? ((await response.json()) as Zone[]) : [];
  } catch {
    return [];
  }
}

/** Côté long maximal avant l'envoi (section 7.6) : le serveur ré-encode ensuite en 320, 800 et 1 600 px. */
const MAX_SIDE = 1600;

/**
 * Réduit la photo dans le navigateur avant l'envoi : beaucoup moins de données sur mobile.
 * Si le navigateur ne sait pas lire le format (HEIC sur certains appareils), le fichier part tel quel
 * et le serveur répond par un message clair.
 */
export async function compressPhoto(file: File): Promise<{ blob: Blob; name: string }> {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    if (!blob) return { blob: file, name: file.name };
    return { blob, name: file.name.replace(/\.[^.]+$/, "") + ".jpg" };
  } catch {
    return { blob: file, name: file.name };
  }
}
