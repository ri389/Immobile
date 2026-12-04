import {
  ForbiddenException,
  Injectable,
  SetMetadata,
  type CanActivate,
  type ExecutionContext,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { RoleCode } from "@immobile/shared";
import type { Request } from "express";
import type { AccessClaims } from "./tokens";

const ROLES_KEY = "immobile:roles";

/** Rôles autorisés sur une route ; à combiner avec AccessGuard, placé avant. */
export const Roles = (...roles: RoleCode[]) => SetMetadata(ROLES_KEY, roles);

/** Équipe de modération : les rôles supérieurs héritent des droits des modérateurs. */
export const MODERATION_ROLES: RoleCode[] = ["moderator", "admin", "superadmin"];
/** Seuls les vérificateurs et supérieurs voient les pièces justificatives (section 17.3). */
export const DOCUMENT_ROLES: RoleCode[] = ["verifier", "moderator", "admin", "superadmin"];

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<RoleCode[] | undefined>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required?.length) return true;
    const auth = context.switchToHttp().getRequest<Request & { auth?: AccessClaims }>().auth;
    if (auth && auth.roles.some((role) => (required as string[]).includes(role))) return true;
    throw new ForbiddenException({
      statusCode: 403,
      error: "Forbidden",
      code: "forbidden",
      message: "Vous n'avez pas les droits nécessaires.",
    });
  }
}

/**
 * Espace vendeur fermé à l'équipe de modération : un compte qui juge les annonces n'en publie pas
 * (sinon il pourrait valider les siennes). À placer après AccessGuard.
 */
@Injectable()
export class NotStaffGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const auth = context.switchToHttp().getRequest<Request & { auth?: AccessClaims }>().auth;
    if (!auth?.roles.some((role) => (MODERATION_ROLES as string[]).includes(role))) return true;
    throw new ForbiddenException({
      statusCode: 403,
      error: "Forbidden",
      code: "staff_cannot_sell",
      message: "Les comptes de l'équipe de modération ne peuvent pas publier d'annonces.",
    });
  }
}
