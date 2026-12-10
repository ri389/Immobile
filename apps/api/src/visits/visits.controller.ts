import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  acceptVisitSchema,
  cancelVisitSchema,
  createVisitSchema,
  proposeVisitSlotsSchema,
  refuseVisitSchema,
  type AcceptVisitInput,
  type CancelVisitInput,
  type CreateVisitInput,
  type ProposeVisitSlotsInput,
  type RefuseVisitInput,
} from "@immobile/shared";
import { AccessGuard, CurrentAuth } from "../auth/access.guard";
import type { AccessClaims } from "../auth/tokens";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { VisitsService } from "./visits.service";

/** Demandes de visite (M10) : envoi par le client, réponse du vendeur, suivi des deux côtés. */
@ApiTags("visites")
@ApiCookieAuth()
@Controller()
@UseGuards(AccessGuard)
export class VisitsController {
  constructor(private readonly visits: VisitsService) {}

  @Post("listings/:id/visits")
  @ApiOperation({
    summary: "Demander une visite (1 à 3 créneaux, entre 24 h et 60 jours)",
  })
  create(
    @Param("id", new ParseUUIDPipe()) listingId: string,
    @Body(new ZodValidationPipe(createVisitSchema)) body: CreateVisitInput,
    @CurrentAuth() auth: AccessClaims,
  ) {
    return this.visits.create(auth.sub, listingId, body);
  }

  @Get("visits")
  @ApiOperation({ summary: "Mes demandes de visite envoyées" })
  mine(@CurrentAuth() auth: AccessClaims) {
    return this.visits.list(auth.sub, "client");
  }

  @Get("visits/summary")
  @ApiOperation({ summary: "Ce qui attend ma réponse (badges de l'en-tête)" })
  summary(@CurrentAuth() auth: AccessClaims) {
    return this.visits.summary(auth.sub);
  }

  @Get("seller/visits")
  @ApiOperation({ summary: "Demandes de visite reçues sur mes annonces" })
  received(@CurrentAuth() auth: AccessClaims) {
    return this.visits.list(auth.sub, "seller");
  }

  @Post("visits/:id/accept")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Accepter un créneau (vendeur : créneau du client ; client : créneau proposé par le vendeur)",
  })
  accept(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(acceptVisitSchema)) body: AcceptVisitInput,
    @CurrentAuth() auth: AccessClaims,
  ) {
    return this.visits.accept(auth.sub, id, body.slotId, body.force);
  }

  @Post("visits/:id/propose")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Vendeur : proposer d'autres créneaux" })
  propose(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(proposeVisitSlotsSchema))
    body: ProposeVisitSlotsInput,
    @CurrentAuth() auth: AccessClaims,
  ) {
    return this.visits.propose(auth.sub, id, body.slots, body.message);
  }

  @Post("visits/:id/refuse")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Vendeur : refuser avec un motif" })
  refuse(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(refuseVisitSchema)) body: RefuseVisitInput,
    @CurrentAuth() auth: AccessClaims,
  ) {
    return this.visits.refuse(auth.sub, id, body.reason);
  }

  @Post("visits/:id/cancel")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Annuler la demande ou la visite (client ou vendeur), avec un motif de la liste",
  })
  cancel(
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(cancelVisitSchema)) body: CancelVisitInput,
    @CurrentAuth() auth: AccessClaims,
  ) {
    return this.visits.cancel(auth.sub, id, body);
  }
}
