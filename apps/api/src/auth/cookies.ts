import type { CookieOptions, Request, Response } from "express";
import type { Env } from "../config/env";

export const ACCESS_COOKIE = "immobile_access";
export const REFRESH_COOKIE = "immobile_refresh";
/**
 * Témoin lisible par le site (non HttpOnly, sans aucun secret) : il indique seulement
 * qu'une session existe, pour éviter d'interroger l'API quand personne n'est connecté.
 */
export const SESSION_HINT_COOKIE = "immobile_session";
/** Le jeton de renouvellement n'est envoyé qu'aux routes d'authentification. */
const REFRESH_PATH = "/api/v1/auth";

/** Lit les cookies de l'en-tête (Express ne les décode pas sans intergiciel). */
export function readCookie(request: Request, name: string): string | undefined {
  const header = request.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    if (part.slice(0, index).trim() === name) {
      try {
        return decodeURIComponent(part.slice(index + 1).trim());
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

/** HttpOnly, SameSite=Lax et Secure en production (section 17.1). */
function baseOptions(env: Env): CookieOptions {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: env.NODE_ENV === "production",
    ...(env.COOKIE_DOMAIN ? { domain: env.COOKIE_DOMAIN } : {}),
  };
}

export function setAuthCookies(
  response: Response,
  env: Env,
  tokens: { access: string; refresh?: string; refreshExpiresAt?: Date; remember: boolean },
) {
  response.cookie(ACCESS_COOKIE, tokens.access, {
    ...baseOptions(env),
    path: "/",
    maxAge: env.ACCESS_TOKEN_TTL_MINUTES * 60_000,
  });
  if (tokens.refresh) {
    response.cookie(REFRESH_COOKIE, tokens.refresh, {
      ...baseOptions(env),
      path: REFRESH_PATH,
      // Sans « Se souvenir de moi », cookie de session : il disparaît à la fermeture du navigateur.
      ...(tokens.remember && tokens.refreshExpiresAt ? { expires: tokens.refreshExpiresAt } : {}),
    });
    response.cookie(SESSION_HINT_COOKIE, "1", {
      ...baseOptions(env),
      httpOnly: false,
      path: "/",
      ...(tokens.remember && tokens.refreshExpiresAt ? { expires: tokens.refreshExpiresAt } : {}),
    });
  }
}

export function clearAuthCookies(response: Response, env: Env) {
  response.clearCookie(ACCESS_COOKIE, { ...baseOptions(env), path: "/" });
  response.clearCookie(REFRESH_COOKIE, { ...baseOptions(env), path: REFRESH_PATH });
  response.clearCookie(SESSION_HINT_COOKIE, { ...baseOptions(env), httpOnly: false, path: "/" });
}
