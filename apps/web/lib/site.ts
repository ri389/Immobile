import type { Locale } from "@immobile/shared";
import { LOCALES } from "@immobile/shared";
import type { Metadata } from "next";

/** URL publique du site, utilisée pour les liens absolus (hreflang, Open Graph). */
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

/**
 * Balises hreflang d'une page (M17) : `path` est le chemin sans la langue,
 * par exemple « /recherche ».
 */
export function alternatesFor(locale: Locale, path = ""): Metadata["alternates"] {
  const languages: Record<string, string> = Object.fromEntries(
    LOCALES.map((item) => [item, `/${item}${path}`]),
  );
  languages["x-default"] = `/fr${path}`;
  return { canonical: `/${locale}${path}`, languages };
}
