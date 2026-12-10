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
export default async function proxy(request: NextRequest) {
  // Tests privés (tunnel) : tout le site, API et fichiers compris, demande un mot de passe.
  const password = process.env.SITE_PASSWORD;
  if (!password) return route(request);

  const token = await testerToken(password);
  const path = request.nextUrl.pathname;
  // Fichiers publics du site (photos d'illustration, icônes, carte, manifeste) : libres. L'optimiseur
  // d'images de Next les redemande en interne sans identifiants, ils doivent donc rester accessibles.
  // Les photos des annonces (/media) et l'API restent protégées.
  if (request.cookies.get(TESTER_COOKIE)?.value === token || isPublicFile(path)) return route(request);

  if (hasSitePassword(request, password)) {
    // Mot de passe saisi : un témoin le remplace ensuite pendant 30 jours.
    const response = route(request);
    response.cookies.set(TESTER_COOKIE, token, {
      httpOnly: true,
      secure: request.nextUrl.protocol === "https:",
      sameSite: "lax",
      path: "/",
      maxAge: TESTER_COOKIE_DAYS * 24 * 3600,
    });
    return response;
  }
  // Seules les pages affichent la demande de mot de passe : les requêtes de fond (carte,
  // photos, API) reçoivent un simple refus, sans rouvrir la fenêtre du navigateur.
  return new NextResponse("Accès réservé aux testeurs d'Immobile.", {
    status: 401,
    headers: isAsset(path)
      ? {}
      : {
          "WWW-Authenticate": 'Basic realm="Immobile (tests)", charset="UTF-8"',
        },
  });
}

function route(request: NextRequest): NextResponse {
  // API relayée, photos et fichiers statiques : rien d'autre à faire.
  if (isAsset(request.nextUrl.pathname)) return NextResponse.next();

  const home = HOME_PATH.exec(request.nextUrl.pathname);
  if (
    home &&
    request.cookies.has(SESSION_HINT_COOKIE) &&
    !request.nextUrl.searchParams.has(HOME_PARAM)
  ) {
    return NextResponse.redirect(new URL(`/${home[1]}/recherche`, request.url));
  }
  return intl(request);
}

function isPublicFile(path: string): boolean {
  return !path.startsWith("/api/") && !path.startsWith("/media/") && /\.[^/]+$/.test(path);
}

function isAsset(path: string): boolean {
  return (
    path.startsWith("/api/") ||
    path.startsWith("/media/") ||
    /\.[^/]+$/.test(path)
  );
}

/** Tests privés : témoin posé après la saisie du mot de passe (SITE_PASSWORD). */
const TESTER_COOKIE = "immobile_testeur";
const TESTER_COOKIE_DAYS = 30;

/** Empreinte du mot de passe gardée dans le témoin (le mot de passe lui-même n'y figure pas). */
async function testerToken(password: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`immobile-testeur:${password}`),
  );
  return Array.from(new Uint8Array(digest), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

/** Identifiant libre, mot de passe SITE_PASSWORD (authentification HTTP basique). */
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
