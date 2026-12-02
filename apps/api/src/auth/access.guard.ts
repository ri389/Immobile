import {
  createParamDecorator,
  Inject,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from "@nestjs/common";
import type { Request } from "express";
import { authSecret, ENV, type Env } from "../config/env";
import { ACCESS_COOKIE, readCookie } from "./cookies";
import { verifyAccessToken, type AccessClaims } from "./tokens";

type AuthenticatedRequest = Request & { auth?: AccessClaims };

/**
 * Exige un jeton d'accès valide, lu dans le cookie HttpOnly du site
 * ou dans l'en-tête « Authorization: Bearer » (applications, outils).
 */
@Injectable()
export class AccessGuard implements CanActivate {
  constructor(@Inject(ENV) private readonly env: Env) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const bearer = request.headers.authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
    const token = bearer ?? readCookie(request, ACCESS_COOKIE);
    const claims = token ? await verifyAccessToken(token, authSecret(this.env)) : null;
    if (!claims) {
      throw new UnauthorizedException({
        statusCode: 401,
        error: "Unauthorized",
        code: "unauthenticated",
        message: "Connexion requise.",
      });
    }
    request.auth = claims;
    return true;
  }
}

/** Revendications du jeton d'accès de la requête (après AccessGuard). */
export const CurrentAuth = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AccessClaims =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().auth!,
);

/** Revendications si la requête porte un jeton d'accès valide, sinon null (routes publiques). */
export async function optionalClaims(request: Request, env: Env): Promise<AccessClaims | null> {
  const bearer = request.headers.authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  const token = bearer ?? readCookie(request, ACCESS_COOKIE);
  return token ? verifyAccessToken(token, authSecret(env)) : null;
}
