import type { Locale } from "@immobile/shared";

/** Prix court des épingles de la carte : « 350 k », « 185 M ». */
export function shortPrice(amount: number, locale: Locale) {
  const nf = new Intl.NumberFormat(locale === "en" ? "en-US" : "fr-FR", { maximumFractionDigits: 1 });
  if (amount >= 1_000_000) return `${nf.format(amount / 1_000_000)} M`;
  return `${nf.format(Math.round(amount / 1000))} k`;
}
