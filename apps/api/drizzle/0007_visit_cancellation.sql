ALTER TABLE "visit_requests" ADD COLUMN "cancelled_by" varchar(10);--> statement-breakpoint
ALTER TABLE "visit_requests" ADD COLUMN "cancel_reason" varchar(40);--> statement-breakpoint
ALTER TABLE "visit_requests" ADD COLUMN "cancel_note" text;