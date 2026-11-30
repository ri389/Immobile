import { DISPLAY_TIME_ZONE } from "@immobile/shared";
import { hasLocale } from "next-intl";
import { getRequestConfig } from "next-intl/server";
import { routing } from "./routing";

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = hasLocale(routing.locales, requested) ? requested : routing.defaultLocale;
  return {
    locale,
    // Affichage à l'heure du Bénin (RG-GEN-06).
    timeZone: DISPLAY_TIME_ZONE,
    messages: (await import(`../messages/${locale}.json`)).default,
  };
});
