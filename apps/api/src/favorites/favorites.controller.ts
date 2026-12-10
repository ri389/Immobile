import {
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Put,
  UseGuards,
} from "@nestjs/common";
import { ApiCookieAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { AccessGuard, CurrentAuth } from "../auth/access.guard";
import type { AccessClaims } from "../auth/tokens";
import { FavoritesService } from "./favorites.service";

/** Favoris (M8) : bouton « Enregistrer » des fiches et page « Mes favoris ». */
@ApiTags("favoris")
@ApiCookieAuth()
@Controller("favorites")
@UseGuards(AccessGuard)
export class FavoritesController {
  constructor(private readonly favorites: FavoritesService) {}

  @Get()
  @ApiOperation({ summary: "Mes annonces enregistrées" })
  list(@CurrentAuth() auth: AccessClaims) {
    return this.favorites.list(auth.sub);
  }

  @Get("ids")
  @ApiOperation({ summary: "Identifiants de mes annonces enregistrées" })
  ids(@CurrentAuth() auth: AccessClaims) {
    return this.favorites.ids(auth.sub);
  }

  @Put(":listingId")
  @ApiOperation({
    summary: "Enregistrer une annonce (sans effet si elle l'est déjà)",
  })
  add(
    @Param("listingId", new ParseUUIDPipe()) listingId: string,
    @CurrentAuth() auth: AccessClaims,
  ) {
    return this.favorites.add(auth.sub, listingId);
  }

  @Delete(":listingId")
  @ApiOperation({ summary: "Retirer une annonce de mes favoris" })
  remove(
    @Param("listingId", new ParseUUIDPipe()) listingId: string,
    @CurrentAuth() auth: AccessClaims,
  ) {
    return this.favorites.remove(auth.sub, listingId);
  }
}
