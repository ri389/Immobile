import { createHash, randomBytes } from "node:crypto";
import { jwtVerify, SignJWT } from "jose";

const ISSUER = "immobile-api";
const AUDIENCE = "immobile";

export interface AccessClaims {
  /** Identifiant de l'utilisateur. */
  sub: string;
  /** Session d'origine, pour la déconnexion et la liste des appareils. */
  sid: string;
  roles: string[];
}

export async function signAccessToken(claims: AccessClaims, secret: string, ttlMinutes: number) {
  return new SignJWT({ sid: claims.sid, roles: claims.roles })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(claims.sub)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${ttlMinutes}m`)
    .sign(new TextEncoder().encode(secret));
}

/** Renvoie les revendications si le jeton est intact et non expiré, sinon null. */
export async function verifyAccessToken(token: string, secret: string): Promise<AccessClaims | null> {
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), {
      issuer: ISSUER,
      audience: AUDIENCE,
      algorithms: ["HS256"],
    });
    if (typeof payload.sub !== "string" || typeof payload.sid !== "string") return null;
    const roles = Array.isArray(payload.roles) ? payload.roles.filter((r): r is string => typeof r === "string") : [];
    return { sub: payload.sub, sid: payload.sid, roles };
  } catch {
    return null;
  }
}

/** Jeton de renouvellement : « <id de session>.<secret aléatoire> ». Seule l'empreinte du secret est stockée. */
export function newRefreshSecret(): string {
  return randomBytes(32).toString("base64url");
}

export function hashRefreshSecret(secret: string): string {
  return createHash("sha256").update(secret).digest("hex");
}

export function formatRefreshToken(sessionId: string, secret: string): string {
  return `${sessionId}.${secret}`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseRefreshToken(token: string | undefined): { sessionId: string; secret: string } | null {
  if (!token) return null;
  const index = token.indexOf(".");
  if (index === -1) return null;
  const sessionId = token.slice(0, index);
  const secret = token.slice(index + 1);
  if (!UUID.test(sessionId) || secret.length < 20) return null;
  return { sessionId, secret };
}
