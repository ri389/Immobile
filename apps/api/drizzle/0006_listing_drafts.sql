ALTER TABLE "listings" DROP CONSTRAINT "listings_price_ck";--> statement-breakpoint
ALTER TABLE "listings" ALTER COLUMN "price_xof" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "properties" ALTER COLUMN "zone_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "properties" ALTER COLUMN "location" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "properties" ALTER COLUMN "landmark" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "listings" ADD CONSTRAINT "listings_price_ck" CHECK ("listings"."price_xof" > 0 OR ("listings"."price_xof" IS NULL AND "listings"."status" = 'draft'));