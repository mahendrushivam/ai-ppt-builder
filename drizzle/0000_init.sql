CREATE TABLE "ai_runs" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"deck_id" text,
	"kind" text NOT NULL,
	"status" text DEFAULT 'running' NOT NULL,
	"request" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"expires_at" timestamp with time zone DEFAULT now() + interval '7 days' NOT NULL,
	CONSTRAINT "ai_runs_kind_valid" CHECK (kind in ('outline', 'generate', 'chat')),
	CONSTRAINT "ai_runs_status_valid" CHECK (status in ('running', 'succeeded', 'partial', 'failed', 'cancelled')),
	CONSTRAINT "ai_runs_finished_when_done" CHECK (("ai_runs"."status" = 'running') = ("ai_runs"."finished_at" is null)),
	CONSTRAINT "ai_runs_retention_max" CHECK (expires_at <= created_at + interval '7 days')
);
--> statement-breakpoint
CREATE TABLE "ai_steps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"seq" integer NOT NULL,
	"kind" text NOT NULL,
	"status" text NOT NULL,
	"dump" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone DEFAULT now() + interval '7 days' NOT NULL,
	CONSTRAINT "ai_steps_run_seq_unique" UNIQUE("run_id","seq"),
	CONSTRAINT "ai_steps_seq_not_negative" CHECK ("ai_steps"."seq" >= 0),
	CONSTRAINT "ai_steps_kind_valid" CHECK (kind in ('outline_draft', 'slide_generate', 'chat_round', 'tool_call', 'image_resolve')),
	CONSTRAINT "ai_steps_status_valid" CHECK (status in ('running', 'succeeded', 'failed', 'skipped')),
	CONSTRAINT "ai_steps_dump_is_object" CHECK (jsonb_typeof("ai_steps"."dump") = 'object'),
	CONSTRAINT "ai_steps_dump_size" CHECK (octet_length(dump::text) <= 65536),
	CONSTRAINT "ai_steps_retention_max" CHECK (expires_at <= created_at + interval '7 days')
);
--> statement-breakpoint
CREATE TABLE "decks" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"doc" jsonb NOT NULL,
	"doc_version" smallint DEFAULT 2 NOT NULL,
	"title" text GENERATED ALWAYS AS (doc ->> 'title') STORED NOT NULL,
	"version" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "decks_id_format" CHECK ("decks"."id" ~ '^deck_[a-z0-9]{12}$'),
	CONSTRAINT "decks_doc_is_object" CHECK (jsonb_typeof("decks"."doc") = 'object'),
	CONSTRAINT "decks_doc_id_matches" CHECK ("decks"."doc" ->> 'id' = "decks"."id"),
	CONSTRAINT "decks_version_not_negative" CHECK ("decks"."version" >= 0)
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessions_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "sessions_token_hash_format" CHECK ("sessions"."token_hash" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "sessions_expiry_after_creation" CHECK ("sessions"."expires_at" > "sessions"."created_at")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"name" text NOT NULL,
	"password_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email"),
	CONSTRAINT "users_email_normalized" CHECK ("users"."email" = lower(btrim("users"."email")) and "users"."email" like '%_@_%'),
	CONSTRAINT "users_email_length" CHECK (char_length("users"."email") <= 254),
	CONSTRAINT "users_name_length" CHECK (char_length(btrim("users"."name")) between 1 and 80)
);
--> statement-breakpoint
ALTER TABLE "ai_runs" ADD CONSTRAINT "ai_runs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_runs" ADD CONSTRAINT "ai_runs_deck_id_decks_id_fk" FOREIGN KEY ("deck_id") REFERENCES "public"."decks"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_steps" ADD CONSTRAINT "ai_steps_run_id_ai_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."ai_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "decks" ADD CONSTRAINT "decks_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_runs_user_recent_idx" ON "ai_runs" USING btree ("user_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "ai_runs_deck_recent_idx" ON "ai_runs" USING btree ("deck_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "ai_runs_expires_idx" ON "ai_runs" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "ai_steps_expires_idx" ON "ai_steps" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "decks_user_recent_idx" ON "decks" USING btree ("user_id","updated_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "sessions_user_idx" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "sessions_expires_idx" ON "sessions" USING btree ("expires_at");