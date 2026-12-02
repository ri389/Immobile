"use client";

import { useSyncExternalStore } from "react";

/**
 * Choix du visiteur sur les cookies facultatifs (mesure d'audience).
 * Les cookies strictement nécessaires (connexion, langue, ce choix lui-même) n'en dépendent pas.
 *
 * Pour brancher un outil facultatif : ne le charger que si `useCookieConsent()?.analytics` est vrai.
 */
export interface CookieConsent {
  analytics: boolean;
  /** Date du choix, au format ISO. */
  decidedAt: string;
}

const COOKIE_NAME = "immobile_consent";
/** Version du bandeau : l'incrémenter redemande le choix à tout le monde (nouvelle catégorie…). */
const CONSENT_VERSION = 1;
/** Le choix est redemandé au bout de 6 mois. */
const MAX_AGE_SECONDS = 6 * 30 * 24 * 3600;
const OPEN_EVENT = "immobile:cookie-settings";

const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cachedConsent: CookieConsent | null = null;

function readRaw(): string | null {
  const part = document.cookie.split(";").find((c) => c.trim().startsWith(`${COOKIE_NAME}=`));
  return part ? decodeURIComponent(part.trim().slice(COOKIE_NAME.length + 1)) : null;
}

/** Lit le choix enregistré ; null si aucun choix valide (absent, expiré ou ancienne version). */
function getConsent(): CookieConsent | null {
  const raw = readRaw();
  if (raw === cachedRaw) return cachedConsent;
  cachedRaw = raw;
  cachedConsent = null;
  if (raw) {
    try {
      const value = JSON.parse(raw) as { v?: number; analytics?: unknown; at?: unknown };
      if (value.v === CONSENT_VERSION && typeof value.analytics === "boolean" && typeof value.at === "string") {
        cachedConsent = { analytics: value.analytics, decidedAt: value.at };
      }
    } catch {
      // Valeur illisible : le bandeau sera de nouveau proposé.
    }
  }
  return cachedConsent;
}

export function saveConsent(analytics: boolean) {
  const value = JSON.stringify({ v: CONSENT_VERSION, analytics, at: new Date().toISOString() });
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${COOKIE_NAME}=${encodeURIComponent(value)}; Max-Age=${MAX_AGE_SECONDS}; Path=/; SameSite=Lax${secure}`;
  for (const listener of listeners) listener();
}

/** Rouvre le bandeau pour modifier le choix (lien « Gérer les cookies »). */
export function openCookieSettings() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

export function onCookieSettingsRequested(handler: () => void) {
  window.addEventListener(OPEN_EVENT, handler);
  return () => window.removeEventListener(OPEN_EVENT, handler);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Choix courant : `undefined` pendant le rendu serveur (rien n'est encore connu),
 * `null` si le visiteur n'a pas encore choisi.
 */
export function useCookieConsent(): CookieConsent | null | undefined {
  return useSyncExternalStore(subscribe, getConsent, () => undefined);
}
