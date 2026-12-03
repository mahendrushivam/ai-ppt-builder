CREATE TABLE "eval_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"mode" text NOT NULL,
	"judge_model" text NOT NULL,
	"alt_judge_model" text NOT NULL,
	"summary" jsonb NOT NULL,
	"results" jsonb NOT NULL,
	CONSTRAINT "eval_runs_mode_valid" CHECK (mode in ('mock', 'live')),
	CONSTRAINT "eval_runs_judges_format" CHECK (judge_model ~ '^(sarvam|groq|gemini):[A-Za-z0-9._/-]{1,100}$' and alt_judge_model ~ '^(sarvam|groq|gemini):[A-Za-z0-9._/-]{1,100}$'),
	CONSTRAINT "eval_runs_summary_is_object" CHECK (jsonb_typeof("eval_runs"."summary") = 'object'),
	CONSTRAINT "eval_runs_results_is_array" CHECK (jsonb_typeof("eval_runs"."results") = 'array'),
	CONSTRAINT "eval_runs_results_size" CHECK (octet_length(results::text) <= 8000000)
);
--> statement-breakpoint
CREATE INDEX "eval_runs_recent_idx" ON "eval_runs" USING btree ("created_at" DESC NULLS LAST);