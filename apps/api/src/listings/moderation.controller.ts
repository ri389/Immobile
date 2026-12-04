import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query, Req, UseGuards } from "@nestjs/common";
import { ApiBody, ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  moderationQuerySchema,
  moderationStatsQuerySchema,
  reasonSchema,
  type ModerationQuery,
  type ModerationStatsQuery,
  type ReasonInput,
} from "@immobile/shared";
import type { Request } from "express";
import { AccessGuard, CurrentAuth } from "../auth/access.guard";
import { MODERATION_ROLES, Roles, RolesGuard } from "../auth/roles.guard";
import type { AccessClaims } from "../auth/tokens";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { ModerationService } from "./moderation.service";

const REASON_BODY = { schema: { example: { reason: "Les photos ne correspondent pas au bien décrit." } } };

/** Back-office de modération des annonces (M15). */
@ApiTags("modération")
@ApiCookieAuth()
@Controller("moderation")
@UseGuards(AccessGuard, RolesGuard)
@Roles(...MODERATION_ROLES)
export class ModerationController {
  constructor(private readonly moderation: ModerationService) {}

  private actor(auth: AccessClaims, request: Request) {
    return { id: auth.sub, ip: request.ip };
  }

  @Get("listings")
  @ApiOperation({ summary: "File de modération (par statut, « pending » par défaut ; les plus anciennes d'abord)" })
  queue(@Query(new ZodValidationPipe(moderationQuerySchema)) query: ModerationQuery) {
    return this.moderation.queue(query);
  }

  @Get("stats")
  @ApiOperation({ summary: "Décisions de modération par jour (7, 14 ou 30 jours) : validées, refusées, retirées" })
  stats(@Query(new ZodValidationPipe(moderationStatsQuerySchema)) query: ModerationStatsQuery) {
    return this.moderation.stats(query.days);
  }

  @Get("listings/:id")
  @ApiOperation({ summary: "Annonce à examiner : position exacte, signaux, justificatifs (liens de 5 minutes)" })
  get(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.moderation.get(id);
  }

  @Post("listings/:id/approve")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Valider et publier" })
  approve(@Param("id", new ParseUUIDPipe()) id: string, @CurrentAuth() auth: AccessClaims, @Req() request: Request) {
    return this.moderation.approve(id, this.actor(auth, request));
  }

  @Post("listings/:id/reject")
  @HttpCode(HttpStatus.OK)
  @ApiBody(REASON_BODY)
  @ApiOperation({ summary: "Refuser avec un motif (envoyé au vendeur)" })
  reject(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(reasonSchema)) body: ReasonInput,
    @CurrentAuth() auth: AccessClaims,
    @Req() request: Request,
  ) {
    return this.moderation.reject(id, body.reason, this.actor(auth, request));
  }

  @Post("listings/:id/suspend")
  @HttpCode(HttpStatus.OK)
  @ApiBody(REASON_BODY)
  @ApiOperation({ summary: "Suspendre (litige, signalements) ; le vendeur ne peut pas lever la suspension" })
  suspend(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(reasonSchema)) body: ReasonInput,
    @CurrentAuth() auth: AccessClaims,
    @Req() request: Request,
  ) {
    return this.moderation.suspend(id, body.reason, this.actor(auth, request));
  }

  @Post("listings/:id/reinstate")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Lever une suspension et republier" })
  reinstate(@Param("id", new ParseUUIDPipe()) id: string, @CurrentAuth() auth: AccessClaims, @Req() request: Request) {
    return this.moderation.reinstate(id, this.actor(auth, request));
  }

  @Post("listings/:id/delete")
  @HttpCode(HttpStatus.OK)
  @ApiBody(REASON_BODY)
  @ApiOperation({ summary: "Supprimer l'annonce (suppression douce, motif envoyé au vendeur, trace dans le journal d'audit)" })
  remove(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(reasonSchema)) body: ReasonInput,
    @CurrentAuth() auth: AccessClaims,
    @Req() request: Request,
  ) {
    return this.moderation.remove(id, body.reason, this.actor(auth, request));
  }

  @Post("proofs/:id/approve")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Accepter un justificatif de propriété" })
  approveProof(@Param("id", new ParseUUIDPipe()) id: string, @CurrentAuth() auth: AccessClaims, @Req() request: Request) {
    return this.moderation.reviewProof(id, "approved", this.actor(auth, request));
  }

  @Post("proofs/:id/reject")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Refuser un justificatif de propriété" })
  rejectProof(@Param("id", new ParseUUIDPipe()) id: string, @CurrentAuth() auth: AccessClaims, @Req() request: Request) {
    return this.moderation.reviewProof(id, "rejected", this.actor(auth, request));
  }
}
