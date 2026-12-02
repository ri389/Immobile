import { Module } from "@nestjs/common";
import { LifecycleService } from "./lifecycle.service";
import { ListingPublicService } from "./listing-public.service";
import { ListingReadService } from "./listing-read.service";
import { ListingSearchService } from "./listing-search.service";
import { ListingsController } from "./listings.controller";
import { MediaService } from "./media.service";
import { ModerationController } from "./moderation.controller";
import { ModerationService } from "./moderation.service";
import { ReviewFlagsService } from "./review-flags.service";
import { SellerController } from "./seller.controller";
import { SellerListingsService } from "./seller-listings.service";
import { ZoneTreeService } from "./zone-tree.service";

/** Annonces : recherche et fiches publiques, espace vendeur, médias, modération, cycle de vie (M3 à M6). */
@Module({
  controllers: [ListingsController, SellerController, ModerationController],
  providers: [
    ZoneTreeService,
    ListingReadService,
    ListingSearchService,
    ListingPublicService,
    ReviewFlagsService,
    SellerListingsService,
    MediaService,
    ModerationService,
    LifecycleService,
  ],
  exports: [ListingReadService, LifecycleService],
})
export class ListingsModule {}
