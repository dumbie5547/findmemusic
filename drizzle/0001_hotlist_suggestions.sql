ALTER TABLE "hotlist_picks" ADD COLUMN "artist_id" text;--> statement-breakpoint
ALTER TABLE "hotlist_picks" ADD COLUMN "dismissed_at" timestamp with time zone;