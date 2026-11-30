ALTER TABLE "inspection" ADD COLUMN "checked_counts" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "photo" ADD COLUMN "purpose" text;