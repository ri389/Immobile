import { Controller, Get, Inject, ServiceUnavailableException } from "@nestjs/common";
import { ApiOkResponse, ApiOperation, ApiServiceUnavailableResponse, ApiTags } from "@nestjs/swagger";
import { SkipThrottle } from "@nestjs/throttler";
import { sql } from "drizzle-orm";
import { DATABASE, type Database } from "../database/database.module";

@ApiTags("health")
@SkipThrottle()
@Controller("health")
export class HealthController {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  @Get()
  @ApiOperation({ summary: "Vérifier que l'API et la base de données répondent" })
  @ApiOkResponse({ schema: { example: { status: "ok", service: "immobile-api", database: "up" } } })
  @ApiServiceUnavailableResponse({ description: "La base de données ne répond pas." })
  async getHealth() {
    try {
      await this.db.execute(sql`select 1`);
    } catch {
      throw new ServiceUnavailableException({
        status: "error",
        service: "immobile-api",
        database: "down",
      });
    }
    return { status: "ok", service: "immobile-api", database: "up" };
  }
}
