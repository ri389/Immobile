import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

/**
 * Redirige « / » et toute URL sans langue vers /fr ou /en selon le navigateur,
 * puis mémorise le choix (M17).
 */
export default createMiddleware(routing);

export const config = {
  // Ignore les fichiers internes de Next.js et les fichiers statiques (avec extension).
  matcher: "/((?!api|_next|_vercel|.*\\..*).*)",
};
