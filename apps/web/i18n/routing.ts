import { DEFAULT_LOCALE, LOCALES } from "@immobile/shared";
import { defineRouting } from "next-intl/routing";

/** URL préfixées par la langue (/fr/…, /en/…), français par défaut (M17). */
export const routing = defineRouting({
  locales: LOCALES,
  defaultLocale: DEFAULT_LOCALE,
  localePrefix: "always",
});
