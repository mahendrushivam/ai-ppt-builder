ALTER TABLE "eval_runs" ALTER COLUMN "summary" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "eval_runs" ALTER COLUMN "results" SET DEFAULT '[]'::jsonb;--> statement-breakpoint
ALTER TABLE "eval_runs" ADD COLUMN "status" text DEFAULT 'succeeded' NOT NULL;--> statement-breakpoint
ALTER TABLE "eval_runs" ADD COLUMN "source" text DEFAULT 'cli' NOT NULL;--> statement-breakpoint
ALTER TABLE "eval_runs" ADD COLUMN "triggered_by" uuid;--> statement-breakpoint
ALTER TABLE "eval_runs" ADD COLUMN "git_sha" text;--> statement-breakpoint
ALTER TABLE "eval_runs" ADD COLUMN "config" jsonb;--> statement-breakpoint
ALTER TABLE "eval_runs" ADD COLUMN "progress_done" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "eval_runs" ADD COLUMN "progress_total" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "eval_runs" ADD COLUMN "started_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "eval_runs" ADD COLUMN "finished_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "eval_runs" ADD COLUMN "heartbeat_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "eval_runs" ADD COLUMN "error" text;--> statement-breakpoint
ALTER TABLE "eval_runs" ADD CONSTRAINT "eval_runs_triggered_by_users_id_fk" FOREIGN KEY ("triggered_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "eval_runs_queue_idx" ON "eval_runs" USING btree ("status","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "eval_runs_one_active_per_user" ON "eval_runs" USING btree ("triggered_by") WHERE status in ('queued', 'running');--> statement-breakpoint
ALTER TABLE "eval_runs" ADD CONSTRAINT "eval_runs_status_valid" CHECK (status in ('queued', 'running', 'succeeded', 'failed', 'cancelled', 'interrupted'));--> statement-breakpoint
ALTER TABLE "eval_runs" ADD CONSTRAINT "eval_runs_source_valid" CHECK (source in ('cli', 'dashboard'));--> statement-breakpoint
ALTER TABLE "eval_runs" ADD CONSTRAINT "eval_runs_summary_when_succeeded" CHECK ("eval_runs"."status" <> 'succeeded' or "eval_runs"."summary" is not null);--> statement-breakpoint
ALTER TABLE "eval_runs" ADD CONSTRAINT "eval_runs_git_sha_format" CHECK ("eval_runs"."git_sha" is null or "eval_runs"."git_sha" ~ '^[0-9a-f]{7,40}$');--> statement-breakpoint
ALTER TABLE "eval_runs" ADD CONSTRAINT "eval_runs_config_is_object" CHECK (jsonb_typeof("eval_runs"."config") = 'object');--> statement-breakpoint
ALTER TABLE "eval_runs" ADD CONSTRAINT "eval_runs_progress_valid" CHECK ("eval_runs"."progress_done" >= 0 and "eval_runs"."progress_done" <= "eval_runs"."progress_total" and "eval_runs"."progress_total" <= 1000);--> statement-breakpoint
ALTER TABLE "eval_runs" ADD CONSTRAINT "eval_runs_error_length" CHECK (char_length("eval_runs"."error") <= 500);