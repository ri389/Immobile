import { Body, Controller, HttpCode, HttpStatus, Inject, Post, Req } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { contactSchema, type ContactInput } from "@immobile/shared";
import type { Request } from "express";
import { optionalClaims } from "../auth/access.guard";
import { ENV, type Env } from "../config/env";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { ContactService } from "./contact.service";

const HOUR_MS = 3_600_000;

/** Page Contact du site. */
@ApiTags("contact")
@Controller("contact")
export class ContactController {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly contact: ContactService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  @Throttle({ default: { limit: 5, ttl: HOUR_MS } })
  @ApiOperation({ summary: "Écrire à l'équipe Immobile (5 messages par heure au plus)" })
  async send(@Body(new ZodValidationPipe(contactSchema)) body: ContactInput, @Req() request: Request) {
    const claims = await optionalClaims(request, this.env);
    return this.contact.send(body, claims?.sub ?? null);
  }
}
