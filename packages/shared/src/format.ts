import { CURRENCY, type Locale } from "./constants";

/** Espace fine insécable (U+202F) et espace insécable (U+00A0) produites par Intl. */
const NON_BREAKING_SPACES = new RegExp("[\\u202f\\u00a0]", "g");

/** Formate un montant entier en francs CFA : « 150 000 FCFA » (M17). */
export function formatPriceXof(amount: number, locale: Locale): string {
  const formatted = new Intl.NumberFormat(locale === "en" ? "en-US" : "fr-FR", {
    maximumFractionDigits: 0,
  })
    .format(amount)
    .replace(NON_BREAKING_SPACES, " ");
  return `${formatted} FCFA`;
}

export const CURRENCY_LABEL = { code: CURRENCY, symbol: "FCFA" } as const;
