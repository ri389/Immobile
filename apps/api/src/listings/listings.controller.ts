import { Controller, Get, HttpCode, HttpStatus, Inject, Param, ParseUUIDPipe, Post, Query, Req, Res } from "@nestjs/common";
import { ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import {
  listingMapQuerySchema,
  listingQuerySchema,
  type ListingMapQuery,
  type ListingQuery,
} from "@immobile/shared";
import { asc, eq } from "drizzle-orm";
import type { Request, Response } from "express";
import { optionalClaims } from "../auth/access.guard";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { ENV, type Env } from "../config/env";
import { DATABASE, type Database } from "../database/database.module";
import { amenities, propertyTypes } from "../database/schema";
import { LifecycleService } from "./lifecycle.service";
import { ListingPublicService } from "./listing-public.service";
import { ListingSearchService } from "./listing-search.service";

@ApiTags("annonces")
@Controller()
export class ListingsController {
  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(DATABASE) private readonly db: Database,
    private readonly search: ListingSearchService,
    private readonly publicListings: ListingPublicService,
    private readonly lifecycle: LifecycleService,
  ) {}

  @Get("property-types")
  @ApiOperation({ summary: "Types de biens (libellés FR/EN, catégorie)" })
  propertyTypes() {
    return this.db
      .select({
        code: propertyTypes.code,
        category: propertyTypes.category,
        labelFr: propertyTypes.labelFr,
        labelEn: propertyTypes.labelEn,
      })
      .from(propertyTypes)
      .where(eq(propertyTypes.isActive, true))
      .orderBy(asc(propertyTypes.position));
  }

  @Get("amenities")
  @ApiOperation({ summary: "Équipements (eau SONEB, électricité SBEE, forage…)" })
  amenities() {
    return this.db
      .select({ code: amenities.code, labelFr: amenities.labelFr, labelEn: amenities.labelEn })
      .from(amenities)
      .where(eq(amenities.isActive, true))
      .orderBy(asc(amenities.position));
  }

  @Get("listings")
  @ApiOperation({
    summary: "Rechercher des annonces (M3)",
    description:
      "Filtres : transaction, zone (identifiant ou slug, sous-zones incluses), type (liste), category, minPrice, maxPrice, " +
      "minSurface, maxSurface, minBedrooms, minBathrooms, amenities (liste), condition, furnished, maxAdvanceMonths, " +
      "maxDepositMonths, noAgencyFee, publishedWithinDays, bbox (ouest,sud,est,nord), lat + lng + radiusKm. " +
      "Tri : relevance, recent, price_asc, price_desc, distance. Les positions renvoyées sont floutées (≈ 300 m).",
  })
  list(@Query(new ZodValidationPipe(listingQuerySchema)) query: ListingQuery) {
    return this.search.search(query);
  }

  @Get("listings/map")
  @ApiOperation({ summary: "Points de la carte (positions floutées), mêmes filtres que la recherche" })
  map(@Query(new ZodValidationPipe(listingMapQuerySchema)) query: ListingMapQuery) {
    return this.search.mapPoints(query);
  }

  @Get("listings/confirm-availability")
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @ApiOperation({
    summary: "Lien « Toujours disponible » des e-mails de rappel : reconfirme l'annonce puis renvoie vers le site",
  })
  async confirmAvailability(@Query("token") token: string | undefined, @Res() response: Response) {
    const listing = token ? await this.lifecycle.confirmWithToken(token) : null;
    const site = this.env.WEB_ORIGIN.replace(/\/$/, "");
    response.redirect(
      HttpStatus.SEE_OTHER,
      listing ? `${site}/fr/annonce/${listing.slug}?disponibilite=confirmee` : `${site}/fr?disponibilite=lien-expire`,
    );
  }

  @Get("listings/:slug")
  @ApiOperation({ summary: "Fiche d'une annonce (M4)" })
  @ApiResponse({ status: 404, description: "Annonce inconnue, ou non publiée (visible seulement par son vendeur et la modération)." })
  @ApiResponse({ status: 410, description: "Annonce retirée par son vendeur." })
  async detail(@Param("slug") slug: string, @Req() request: Request) {
    return this.publicListings.detail(slug, await optionalClaims(request, this.env));
  }

  @Post("listings/:id/views")
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @ApiOperation({ summary: "Compter une vue (une par visiteur et par 24 h, hors vendeur et robots)" })
  async view(@Param("id", new ParseUUIDPipe()) id: string, @Req() request: Request) {
    await this.publicListings.recordView(
      id,
      { ip: request.ip, userAgent: request.headers["user-agent"] },
      await optionalClaims(request, this.env),
    );
  }
}
