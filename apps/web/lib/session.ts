"use client";

import type { SessionUser } from "@immobile/shared";
import { useEffect, useSyncExternalStore } from "react";
import { API_URL, apiPost } from "./api";

/**
 * Session du visiteur, partagée par tous les composants de la page.
 * Les jetons restent dans des cookies HttpOnly posés par l'API : le site ne les voit jamais,
 * il ne connaît que l'utilisateur renvoyé par /auth/me ou /auth/refresh.
 */
export type SessionState =
  | { status: "loading" }
  | { status: "anonymous" }
  | { status: "authenticated"; user: SessionUser };

/** Cookie témoin posé par l'API (sans secret) : présent seulement si une session existe. */
const SESSION_HINT_COOKIE = "immobile_session";

let state: SessionState = { status: "loading" };
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function setState(next: SessionState) {
  state = next;
  for (const listener of listeners) listener();
}

function hasSessionHint(): boolean {
  return document.cookie.split(";").some((part) => part.trim().startsWith(`${SESSION_HINT_COOKIE}=`));
}

async function fetchMe(): Promise<Response | null> {
  try {
    return await fetch(`${API_URL}/auth/me`, { credentials: "include", headers: { accept: "application/json" } });
  } catch {
    return null;
  }
}

/** Interroge l'API une seule fois par chargement de page ; renouvelle le jeton d'accès s'il a expiré. */
export function loadSession(): Promise<void> {
  if (loading) return loading;
  loading = (async () => {
    if (!hasSessionHint()) {
      setState({ status: "anonymous" });
      return;
    }
    let response = await fetchMe();
    if (response?.status === 401) {
      const refreshed = await apiPost<{ user: SessionUser }>("/auth/refresh", {});
      if (refreshed.ok) {
        setState({ status: "authenticated", user: refreshed.data.user });
        return;
      }
      response = null;
    }
    if (response?.ok) {
      const body = (await response.json()) as { user: SessionUser };
      setState({ status: "authenticated", user: body.user });
    } else {
      setState({ status: "anonymous" });
    }
  })();
  return loading;
}

/** Après une connexion réussie : l'en-tête se met à jour sans recharger la page. */
export function signedIn(user: SessionUser) {
  loading = Promise.resolve();
  setState({ status: "authenticated", user });
}

/** La session a été fermée côté serveur (ex. après un changement de mot de passe). */
export function sessionEnded() {
  loading = Promise.resolve();
  setState({ status: "anonymous" });
}

export async function signOut() {
  await apiPost("/auth/logout", {});
  loading = Promise.resolve();
  setState({ status: "anonymous" });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const SERVER_STATE: SessionState = { status: "loading" };

export function useSession(): SessionState {
  const current = useSyncExternalStore(subscribe, () => state, () => SERVER_STATE);
  useEffect(() => {
    void loadSession();
  }, []);
  return current;
}
