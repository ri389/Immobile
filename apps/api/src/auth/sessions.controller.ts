import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import type { Response } from "express";
import { ENV, type Env } from "../config/env";
import { AccessGuard, CurrentAuth } from "./access.guard";
import { clearAuthCookies } from "./cookies";
import { SessionsService } from "./sessions.service";
import type { AccessClaims } from "./tokens";

/** Appareils connectés : liste et déconnexion à distance (section 7.1, point 5). */
@ApiTags("auth")
@ApiCookieAuth()
@Controller("auth/sessions")
@UseGuards(AccessGuard)
export class SessionsController {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly sessions: SessionsService,
  ) {}

  /** Refuse une session fermée entre-temps, même si son jeton d'accès n'a pas encore expiré. */
  private async ensureActive(auth: AccessClaims) {
    if (!(await this.sessions.isActive(auth.sid, auth.sub))) {
      throw new UnauthorizedException({
        statusCode: 401,
        error: "Unauthorized",
        code: "session_revoked",
        message: "Cette session a été fermée : reconnectez-vous.",
      });
    }
  }

  @Get()
  @ApiOperation({ summary: "Lister les appareils connectés à mon compte" })
  async list(@CurrentAuth() auth: AccessClaims) {
    await this.ensureActive(auth);
    return { sessions: await this.sessions.listForUser(auth.sub, auth.sid) };
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Déconnecter un appareil" })
  @ApiResponse({ status: 404, description: "Appareil inconnu, déjà déconnecté ou appartenant à un autre compte." })
  async revoke(
    @CurrentAuth() auth: AccessClaims,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.ensureActive(auth);
    if (!(await this.sessions.revokeOwn(auth.sub, id))) {
      throw new NotFoundException({
        statusCode: 404,
        error: "Not Found",
        code: "session_not_found",
        message: "Appareil introuvable ou déjà déconnecté.",
      });
    }
    if (id === auth.sid) clearAuthCookies(response, this.env);
  }

  @Post("revoke-others")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Déconnecter tous les autres appareils" })
  async revokeOthers(@CurrentAuth() auth: AccessClaims) {
    await this.ensureActive(auth);
    return { revoked: await this.sessions.revokeOthers(auth.sub, auth.sid) };
  }
}
