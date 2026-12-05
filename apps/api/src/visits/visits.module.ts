import { Module } from "@nestjs/common";
import { ListingsModule } from "../listings/listings.module";
import { VisitsController } from "./visits.controller";
import { VisitsService } from "./visits.service";

@Module({
  imports: [ListingsModule],
  controllers: [VisitsController],
  providers: [VisitsService],
})
export class VisitsModule {}
