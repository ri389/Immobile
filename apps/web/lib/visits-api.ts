"use client";

import type { VisitCancelReason, VisitRequestDto, VisitSummary } from "@immobile/shared";
import { authedRequest } from "./session";

/** Demandes de visite (M10) : envoi, réponses du vendeur, suivi par le client. */
export const visitsApi = {
  create: (listingId: string, body: { slots: string[]; message?: string; sharePhone: boolean }) =>
    authedRequest<VisitRequestDto>("POST", `/listings/${listingId}/visits`, body),
  mine: () => authedRequest<VisitRequestDto[]>("GET", "/visits"),
  received: () => authedRequest<VisitRequestDto[]>("GET", "/seller/visits"),
  summary: () => authedRequest<VisitSummary>("GET", "/visits/summary"),
  accept: (id: string, slotId: string, force = false) =>
    authedRequest<VisitRequestDto>("POST", `/visits/${id}/accept`, {
      slotId,
      force,
    }),
  propose: (id: string, slots: string[], message?: string) =>
    authedRequest<VisitRequestDto>("POST", `/visits/${id}/propose`, {
      slots,
      message,
    }),
  refuse: (id: string, reason: string) => authedRequest<VisitRequestDto>("POST", `/visits/${id}/refuse`, { reason }),
  cancel: (id: string, reason: VisitCancelReason, note?: string) =>
    authedRequest<VisitRequestDto>("POST", `/visits/${id}/cancel`, {
      reason,
      note,
    }),
};

/** Résumé partagé par les composants de la page (en-tête ordinateur et menu mobile) : un seul appel. */
let summaryCache: {
  userId: string;
  promise: Promise<VisitSummary | null>;
} | null = null;

export function loadVisitSummary(userId: string, fresh = false): Promise<VisitSummary | null> {
  if (!fresh && summaryCache?.userId === userId) return summaryCache.promise;
  const promise = visitsApi.summary().then((result) => (result.ok ? result.data : null));
  summaryCache = { userId, promise };
  return promise;
}
