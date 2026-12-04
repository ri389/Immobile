"use client";

import type { ModerationListing } from "@immobile/shared";
import { authedRequest } from "./session";

/** Statuts consultables dans le back-office (onglets de la file). */
export const QUEUE_STATUSES = ["pending", "published", "suspended", "refused"] as const;
export type QueueStatus = (typeof QUEUE_STATUSES)[number];

/** Rôles qui ouvrent le back-office (MODERATION_ROLES côté API). */
export const MODERATION_ROLES = ["moderator", "admin", "superadmin"];

export interface ModerationPage {
  items: ModerationListing[];
  total: number;
  page: number;
  pageSize: number;
}

/** Appels du back-office de modération (M15). */
export const moderationApi = {
  queue: (status: QueueStatus, page = 1, pageSize = 20) =>
    authedRequest<ModerationPage>("GET", `/moderation/listings?status=${status}&page=${page}&pageSize=${pageSize}`),
  listing: (id: string) => authedRequest<ModerationListing>("GET", `/moderation/listings/${id}`),
  approve: (id: string) => authedRequest<ModerationListing>("POST", `/moderation/listings/${id}/approve`),
  reject: (id: string, reason: string) => authedRequest<ModerationListing>("POST", `/moderation/listings/${id}/reject`, { reason }),
  suspend: (id: string, reason: string) => authedRequest<ModerationListing>("POST", `/moderation/listings/${id}/suspend`, { reason }),
  remove: (id: string, reason: string) => authedRequest<{ id: string; deleted: true }>("POST", `/moderation/listings/${id}/delete`, { reason }),
  reinstate: (id: string) => authedRequest<ModerationListing>("POST", `/moderation/listings/${id}/reinstate`),
  reviewProof: (proofId: string, decision: "approve" | "reject") =>
    authedRequest<{ id: string; status: string }>("POST", `/moderation/proofs/${proofId}/${decision}`),
};

export const moderationStatsApi = {
  stats: (days: number) => authedRequest<import("@immobile/shared").ModerationStats>("GET", `/moderation/stats?days=${days}`),
};
