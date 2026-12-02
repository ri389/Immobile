ALTER TABLE "listings" ADD COLUMN "status_changed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "review_flags" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "listings" ADD COLUMN "last_expiry_reminder_days" smallint;--> statement-breakpoint
ALTER TABLE "properties" ADD COLUMN "public_location" geography(Point, 4326);--> statement-breakpoint
CREATE INDEX "properties_public_location_gist" ON "properties" USING gist ("public_location");