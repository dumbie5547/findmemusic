ALTER TABLE "voice_notes" ADD COLUMN "mime_type" text DEFAULT 'audio/webm' NOT NULL;--> statement-breakpoint
ALTER TABLE "voice_notes" ADD COLUMN "data" "bytea";