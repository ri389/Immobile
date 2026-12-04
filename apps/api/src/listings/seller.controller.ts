import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { ApiBody, ApiConsumes, ApiCookieAuth, ApiOperation, ApiParam, ApiTags } from "@nestjs/swagger";
import {
  activateSellerSchema,
  createListingSchema,
  LISTING_STATUSES,
  listingDraftSchema,
  mediaAltSchema,
  mediaOrderSchema,
  ownershipProofTypeSchema,
  videoLinkSchema,
  type ActivateSellerInput,
  type CreateListingInput,
  type ListingDraftInput,
  type ListingStatus,
} from "@immobile/shared";
import { z } from "zod";
import { AccessGuard, CurrentAuth } from "../auth/access.guard";
import { NotStaffGuard } from "../auth/roles.guard";
import type { AccessClaims } from "../auth/tokens";
import { apiError } from "../common/api-error";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { SELLER_ACTIONS, type SellerAction } from "./listing-rules";
import { MediaService, type UploadedFile as File } from "./media.service";
import { SellerListingsService } from "./seller-listings.service";

/** Le serveur refuse au-delà ; la limite paramétrable (10 Mo) est vérifiée ensuite. */
const UPLOAD = FileInterceptor("file", { limits: { fileSize: 15 * 1024 * 1024, files: 1 } });
const FILE_BODY = { schema: { type: "object", properties: { file: { type: "string", format: "binary" } } } };
const statusQuery = z.object({ status: z.enum(LISTING_STATUSES).optional() });

/** Espace vendeur : mode vendeur, annonces, médias et justificatifs (M5, M6). */
@ApiTags("vendeur")
@ApiCookieAuth()
@Controller("seller")
@UseGuards(AccessGuard, NotStaffGuard)
export class SellerController {
  constructor(
    private readonly listings: SellerListingsService,
    private readonly mediaService: MediaService,
  ) {}

  @Post("activate")
  @ApiOperation({ summary: "Activer le mode vendeur (« Je veux publier des annonces »)" })
  @ApiBody({ schema: { example: { sellerType: "individual" } } })
  activate(@CurrentAuth() auth: AccessClaims, @Body(new ZodValidationPipe(activateSellerSchema)) body: ActivateSellerInput) {
    return this.listings.activateSeller(auth.sub, body);
  }

  @Get("profile")
  @ApiOperation({ summary: "Profil vendeur : niveau de vérification, annonces actives et plafond" })
  async profile(@CurrentAuth() auth: AccessClaims) {
    const profile = await this.listings.sellerProfile(auth.sub);
    if (!profile) throw apiError(HttpStatus.NOT_FOUND, "seller_mode_required", "Le mode vendeur n'est pas activé.");
    return profile;
  }

  @Get("listings")
  @ApiOperation({ summary: "Mes annonces (filtre facultatif par statut)" })
  mine(@CurrentAuth() auth: AccessClaims, @Query(new ZodValidationPipe(statusQuery)) query: { status?: ListingStatus }) {
    return this.listings.listMine(auth.sub, query.status);
  }

  @Post("listings")
  @ApiOperation({ summary: "Créer un brouillon (étape 1 : transaction et type de bien)" })
  @ApiBody({ schema: { example: { transaction: "rent", typeCode: "apartment" } } })
  create(@CurrentAuth() auth: AccessClaims, @Body(new ZodValidationPipe(createListingSchema)) body: CreateListingInput) {
    return this.listings.create(auth.sub, body);
  }

  @Get("listings/:id")
  @ApiOperation({ summary: "Une de mes annonces, avec la position exacte et les champs manquants" })
  one(@CurrentAuth() auth: AccessClaims, @Param("id", new ParseUUIDPipe()) id: string) {
    return this.listings.getMine(auth.sub, id);
  }

  @Patch("listings/:id")
  @ApiOperation({ summary: "Sauvegarder le brouillon ou modifier l'annonce (changement critique → modération)" })
  @ApiBody({
    schema: {
      example: {
        zoneId: "uuid-de-la-zone",
        location: { lat: 6.3528, lng: 2.3753 },
        landmark: "À 200 m de la pharmacie, 2e rue à gauche",
        surfaceM2: 85,
        bedrooms: 3,
        title: "Appartement 3 chambres lumineux à Fidjrossè",
        priceXof: 150000,
        advanceMonths: 3,
        depositMonths: 2,
        amenities: ["water_soneb", "electricity_sbee"],
      },
    },
  })
  update(
    @CurrentAuth() auth: AccessClaims,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(listingDraftSchema)) body: ListingDraftInput,
  ) {
    return this.listings.update(auth.sub, id, body);
  }

  @Delete("listings/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Supprimer un brouillon ou une annonce refusée" })
  remove(@CurrentAuth() auth: AccessClaims, @Param("id", new ParseUUIDPipe()) id: string) {
    return this.listings.remove(auth.sub, id);
  }

  @Post("listings/:id/submit")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Soumettre l'annonce (modération, ou publication directe pour un vendeur vérifié)" })
  submit(@CurrentAuth() auth: AccessClaims, @Param("id", new ParseUUIDPipe()) id: string) {
    return this.listings.submit(auth.sub, id);
  }

  @Post("listings/:id/relist")
  @ApiOperation({ summary: "Republier le bien à partir de cette annonce (nouveau brouillon prérempli)" })
  relist(@CurrentAuth() auth: AccessClaims, @Param("id", new ParseUUIDPipe()) id: string) {
    return this.listings.relist(auth.sub, id);
  }

  @Post("listings/:id/photos")
  @UseInterceptors(UPLOAD)
  @ApiConsumes("multipart/form-data")
  @ApiBody(FILE_BODY)
  @ApiOperation({ summary: "Ajouter une photo (JPEG, PNG ou WebP, 10 Mo maximum)" })
  addPhoto(@CurrentAuth() auth: AccessClaims, @Param("id", new ParseUUIDPipe()) id: string, @UploadedFile() file?: File) {
    return this.mediaService.uploadImage(auth.sub, id, file, "photo");
  }

  @Post("listings/:id/plans")
  @UseInterceptors(UPLOAD)
  @ApiConsumes("multipart/form-data")
  @ApiBody(FILE_BODY)
  @ApiOperation({ summary: "Ajouter un plan (image, facultatif)" })
  addPlan(@CurrentAuth() auth: AccessClaims, @Param("id", new ParseUUIDPipe()) id: string, @UploadedFile() file?: File) {
    return this.mediaService.uploadImage(auth.sub, id, file, "plan");
  }

  @Put("listings/:id/video")
  @ApiOperation({ summary: "Définir le lien vidéo (YouTube ou Vimeo)" })
  @ApiBody({ schema: { example: { url: "https://www.youtube.com/watch?v=..." } } })
  video(
    @CurrentAuth() auth: AccessClaims,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(videoLinkSchema)) body: { url: string },
  ) {
    return this.mediaService.setVideo(auth.sub, id, body.url);
  }

  @Put("listings/:id/media/order")
  @ApiOperation({ summary: "Réordonner photos et plans (la première photo devient la couverture)" })
  reorder(
    @CurrentAuth() auth: AccessClaims,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(mediaOrderSchema)) body: { mediaIds: string[] },
  ) {
    return this.mediaService.reorder(auth.sub, id, body.mediaIds);
  }

  @Patch("listings/:id/media/:mediaId")
  @ApiOperation({ summary: "Texte alternatif d'une photo" })
  alt(
    @CurrentAuth() auth: AccessClaims,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Param("mediaId", new ParseUUIDPipe()) mediaId: string,
    @Body(new ZodValidationPipe(mediaAltSchema)) body: { altFr?: string | null; altEn?: string | null },
  ) {
    return this.mediaService.setAlt(auth.sub, id, mediaId, body);
  }

  @Delete("listings/:id/media/:mediaId")
  @ApiOperation({ summary: "Retirer une photo, un plan ou la vidéo" })
  removeMedia(
    @CurrentAuth() auth: AccessClaims,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Param("mediaId", new ParseUUIDPipe()) mediaId: string,
  ) {
    return this.mediaService.remove(auth.sub, id, mediaId);
  }

  @Get("listings/:id/proofs")
  @ApiOperation({ summary: "Justificatifs déposés et leur état" })
  proofs(@CurrentAuth() auth: AccessClaims, @Param("id", new ParseUUIDPipe()) id: string) {
    return this.mediaService.proofs(auth.sub, id);
  }

  @Post("listings/:id/proofs")
  @UseInterceptors(UPLOAD)
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      properties: { file: { type: "string", format: "binary" }, docType: { type: "string", example: "land_title" } },
    },
  })
  @ApiOperation({ summary: "Déposer un justificatif du droit de proposer le bien (PDF, JPEG, PNG ; privé)" })
  addProof(
    @CurrentAuth() auth: AccessClaims,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(ownershipProofTypeSchema)) body: { docType: string },
    @UploadedFile() file?: File,
  ) {
    return this.mediaService.uploadProof(auth.sub, id, file, body.docType);
  }

  @Delete("listings/:id/proofs/:proofId")
  @ApiOperation({ summary: "Retirer un justificatif pas encore examiné" })
  removeProof(
    @CurrentAuth() auth: AccessClaims,
    @Param("id", new ParseUUIDPipe()) id: string,
    @Param("proofId", new ParseUUIDPipe()) proofId: string,
  ) {
    return this.mediaService.removeProof(auth.sub, id, proofId);
  }

  @Post("listings/:id/:action")
  @HttpCode(HttpStatus.OK)
  @ApiParam({ name: "action", enum: SELLER_ACTIONS })
  @ApiOperation({
    summary: "Changer le statut",
    description:
      "suspend, resume, under-offer, available (fin de « sous offre »), close (louée/vendue), archive, confirm (« toujours disponible » : 60 jours de plus).",
  })
  action(@CurrentAuth() auth: AccessClaims, @Param("id", new ParseUUIDPipe()) id: string, @Param("action") action: string) {
    if (!(SELLER_ACTIONS as string[]).includes(action)) {
      throw apiError(HttpStatus.NOT_FOUND, "unknown_action", "Action inconnue.");
    }
    return this.listings.transition(auth.sub, id, action as SellerAction);
  }
}
