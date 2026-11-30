import type messages from "./messages/fr.json";
import type { routing } from "./i18n/routing";

// Typage des clés de traduction : une clé manquante ou mal orthographiée ne compile pas.
declare module "next-intl" {
  interface AppConfig {
    Locale: (typeof routing.locales)[number];
    Messages: typeof messages;
  }
}
