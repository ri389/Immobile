"use client";

import type { ListingCard } from "@immobile/shared";
import { useEffect, useSyncExternalStore } from "react";
import { authedRequest } from "./session";

/** Favoris (M8) : bouton « Enregistrer » des fiches et page « Mes favoris ». */
export const favoritesApi = {
  list: () => authedRequest<ListingCard[]>("GET", "/favorites"),
  ids: () => authedRequest<string[]>("GET", "/favorites/ids"),
  add: (listingId: string) =>
    authedRequest<{ saved: true }>("PUT", `/favorites/${listingId}`),
  remove: (listingId: string) =>
    authedRequest<{ saved: false }>("DELETE", `/favorites/${listingId}`),
};

/**
 * Annonces enregistrées du compte connecté, partagées par tous les boutons de la page :
 * un seul appel, et un bouton qui change met les autres à jour.
 */
let store: { userId: string; ids: Set<string> | null } | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

function load(userId: string) {
  if (store?.userId === userId) return;
  store = { userId, ids: null };
  void favoritesApi.ids().then((result) => {
    if (store?.userId !== userId) return;
    store = { userId, ids: new Set(result.ok ? result.data : []) };
    emit();
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** `null` tant que la liste n'est pas chargée (ou sans compte connecté). */
export function useFavoriteIds(userId: string | null): Set<string> | null {
  useEffect(() => {
    if (userId) load(userId);
  }, [userId]);
  return useSyncExternalStore(
    subscribe,
    () => (userId && store?.userId === userId ? store.ids : null),
    () => null,
  );
}

/** Enregistre ou retire une annonce ; l'état change tout de suite et revient en arrière en cas d'échec. */
export async function toggleFavorite(
  listingId: string,
  saved: boolean,
): Promise<boolean> {
  const set = (value: boolean) => {
    if (!store?.ids) return;
    const ids = new Set(store.ids);
    if (value) ids.add(listingId);
    else ids.delete(listingId);
    store = { ...store, ids };
    emit();
  };
  set(saved);
  const result = saved
    ? await favoritesApi.add(listingId)
    : await favoritesApi.remove(listingId);
  if (!result.ok) set(!saved);
  return result.ok;
}
