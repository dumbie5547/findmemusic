CREATE TABLE "sunday_mixes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"group_id" uuid NOT NULL,
	"week_start" text NOT NULL,
	"entries" jsonb NOT NULL,
	"recap" jsonb NOT NULL,
	"built_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sunday_mixes" ADD CONSTRAINT "sunday_mixes_group_id_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "sunday_mixes_group_week" ON "sunday_mixes" USING btree ("group_id","week_start");