"use client";

import { useEffect } from "react";
import { apiPost } from "@/lib/api";

/** Signale la consultation de la fiche (RG-CON-03 : l'API ne compte qu'une vue par visiteur et par 24 h). */
export function ViewTracker({ listingId }: { listingId: string }) {
  useEffect(() => {
    void apiPost(`/listings/${listingId}/views`, {});
  }, [listingId]);
  return null;
}
