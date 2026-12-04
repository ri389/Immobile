import createMiddleware from "next-intl/middleware";
import { NextResponse, type NextRequest } from "next/server";
import { routing } from "./i18n/routing";

/** Témoin posé par l'API quand une session existe (sans secret : voir apps/api/src/auth/cookies.ts). */
const SESSION_HINT_COOKIE = "immobile_session";
/** Paramètre des liens qui visent volontairement une section de l'accueil (« Notre engagement »…). */
const HOME_PARAM = "accueil";

const intl = createMiddleware(routing);
const HOME_PATH = new RegExp(`^/(${routing.locales.join("|")})/?$`);

/**
 * Une personne connectée arrive directement sur la recherche, pas sur la page de présentation.
 * Vérification « optimiste » sur le témoin de session : si elle a expiré, la recherche reste
 * accessible à tous. Ensuite : « / » et toute URL sans langue vont vers /fr ou /en (M17).
 */
export default function proxy(request: NextRequest) {
  const home = HOME_PATH.exec(request.nextUrl.pathname);
  if (home && request.cookies.has(SESSION_HINT_COOKIE) && !request.nextUrl.searchParams.has(HOME_PARAM)) {
    return NextResponse.redirect(new URL(`/${home[1]}/recherche`, request.url));
  }
  return intl(request);
}

export const config = {
  // Ignore les fichiers internes de Next.js et les fichiers statiques (avec extension).
  matcher: "/((?!api|_next|_vercel|.*\..*).*)",
};
