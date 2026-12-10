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
  // Tests privés (tunnel) : tout le site, API et fichiers compris, demande un mot de passe.
  const password = process.env.SITE_PASSWORD;
  // Le manifeste est demandé par le navigateur sans identifiants : il ne contient rien de privé.
  if (password && request.nextUrl.pathname !== "/manifest.webmanifest" && !hasSitePassword(request, password)) {
    return new NextResponse("Accès réservé aux testeurs d'Immobile.", {
      status: 401,
      headers: { "WWW-Authenticate": 'Basic realm="Immobile (tests)", charset="UTF-8"' },
    });
  }
  // API relayée, photos et fichiers statiques : rien d'autre à faire.
  const path = request.nextUrl.pathname;
  if (path.startsWith("/api/") || path.startsWith("/media/") || /\.[^/]+$/.test(path)) return NextResponse.next();

  const home = HOME_PATH.exec(request.nextUrl.pathname);
  if (home && request.cookies.has(SESSION_HINT_COOKIE) && !request.nextUrl.searchParams.has(HOME_PARAM)) {
    return NextResponse.redirect(new URL(`/${home[1]}/recherche`, request.url));
  }
  return intl(request);
}

/** Identifiant « testeur », mot de passe SITE_PASSWORD (authentification HTTP basique). */
function hasSitePassword(request: NextRequest, password: string): boolean {
  const header = request.headers.get("authorization");
  if (!header?.startsWith("Basic ")) return false;
  try {
    const decoded = atob(header.slice(6));
    return decoded.slice(decoded.indexOf(":") + 1) === password;
  } catch {
    return false;
  }
}

export const config = {
  // Tout sauf les fichiers internes de Next.js : l'API relayée, les photos et la carte passent
  // aussi par ici quand le site est protégé par mot de passe (tests privés).
  matcher: "/((?!_next/static|_next/image|_vercel).*)",
};
