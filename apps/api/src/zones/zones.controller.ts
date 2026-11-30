import { Controller, Get, Query } from "@nestjs/common";
import { ApiOperation, ApiQuery, ApiTags } from "@nestjs/swagger";
import { ZONE_LEVELS, zoneQuerySchema, type ZoneQuery } from "@immobile/shared";
import { ZodValidationPipe } from "../common/zod-validation.pipe";
import { ZonesService } from "./zones.service";

@ApiTags("zones")
@Controller("zones")
export class ZonesController {
  constructor(private readonly zonesService: ZonesService) {}

  @Get()
  @ApiOperation({ summary: "Rechercher des zones (département, commune, quartier)" })
  @ApiQuery({ name: "q", required: false, description: "Texte recherché, ex. « fidjro »" })
  @ApiQuery({ name: "level", required: false, enum: ZONE_LEVELS })
  @ApiQuery({ name: "parentId", required: false })
  @ApiQuery({ name: "limit", required: false, schema: { type: "integer", default: 20, maximum: 50 } })
  search(@Query(new ZodValidationPipe(zoneQuerySchema)) query: ZoneQuery) {
    return this.zonesService.search(query);
  }
}
