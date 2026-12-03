ALTER TABLE "decks" ADD COLUMN "created_by" uuid;--> statement-breakpoint
ALTER TABLE "decks" ADD COLUMN "updated_by" uuid;--> statement-breakpoint
ALTER TABLE "decks" ADD COLUMN "created_with" text DEFAULT 'manual' NOT NULL;--> statement-breakpoint
ALTER TABLE "decks" ADD COLUMN "last_edit_source" text DEFAULT 'manual' NOT NULL;--> statement-breakpoint
ALTER TABLE "decks" ADD CONSTRAINT "decks_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "decks" ADD CONSTRAINT "decks_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "decks" ADD CONSTRAINT "decks_created_with_valid" CHECK (created_with in ('manual', 'ai'));--> statement-breakpoint
ALTER TABLE "decks" ADD CONSTRAINT "decks_last_edit_source_valid" CHECK (last_edit_source in ('manual', 'ai'));--> statement-breakpoint
-- Existing decks were created and last saved by their owner (there was no sharing before this migration).
UPDATE "decks" SET "created_by" = "user_id", "updated_by" = "user_id" WHERE "created_by" IS NULL;
