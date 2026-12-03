CREATE TABLE "pdf_export_files" (
	"export_id" uuid PRIMARY KEY NOT NULL,
	"bytes" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone DEFAULT now() + interval '1 hour' NOT NULL,
	CONSTRAINT "pdf_export_files_size" CHECK (octet_length(bytes) between 1 and 52428800),
	CONSTRAINT "pdf_export_files_is_pdf" CHECK (substring("pdf_export_files"."bytes" from 1 for 5) = '\x255044462d'::bytea),
	CONSTRAINT "pdf_export_files_retention_max" CHECK ("pdf_export_files"."expires_at" <= "pdf_export_files"."created_at" + interval '1 hour')
);
--> statement-breakpoint
CREATE TABLE "pdf_exports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"document_id" text,
	"document_version" integer,
	"status" text DEFAULT 'queued' NOT NULL,
	"options" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"page_count" smallint,
	"byte_size" integer,
	"duration_ms" integer,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"started_at" timestamp with time zone,
	"heartbeat_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"expires_at" timestamp with time zone DEFAULT now() + interval '7 days' NOT NULL,
	CONSTRAINT "pdf_exports_status_valid" CHECK (status in ('queued', 'running', 'succeeded', 'failed', 'cancelled')),
	CONSTRAINT "pdf_exports_started_when_claimed" CHECK (("pdf_exports"."status" = 'queued') = ("pdf_exports"."started_at" is null)),
	CONSTRAINT "pdf_exports_finished_when_done" CHECK (("pdf_exports"."status" in ('queued', 'running')) = ("pdf_exports"."finished_at" is null)),
	CONSTRAINT "pdf_exports_version_when_claimed" CHECK ("pdf_exports"."status" in ('queued', 'cancelled') or "pdf_exports"."document_version" is not null),
	CONSTRAINT "pdf_exports_result_when_succeeded" CHECK ("pdf_exports"."status" <> 'succeeded' or ("pdf_exports"."page_count" is not null and "pdf_exports"."byte_size" is not null and "pdf_exports"."page_count" between 1 and 300 and "pdf_exports"."byte_size" > 0)),
	CONSTRAINT "pdf_exports_error_when_failed" CHECK (("pdf_exports"."status" = 'failed') = ("pdf_exports"."error" is not null)),
	CONSTRAINT "pdf_exports_error_length" CHECK (char_length("pdf_exports"."error") <= 500),
	CONSTRAINT "pdf_exports_options_is_object" CHECK (jsonb_typeof("pdf_exports"."options") = 'object'),
	CONSTRAINT "pdf_exports_version_not_negative" CHECK ("pdf_exports"."document_version" >= 0),
	CONSTRAINT "pdf_exports_retention_max" CHECK (expires_at <= created_at + interval '7 days')
);
--> statement-breakpoint
ALTER TABLE "pdf_export_files" ADD CONSTRAINT "pdf_export_files_export_id_pdf_exports_id_fk" FOREIGN KEY ("export_id") REFERENCES "public"."pdf_exports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pdf_exports" ADD CONSTRAINT "pdf_exports_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pdf_exports" ADD CONSTRAINT "pdf_exports_document_id_documents_id_fk" FOREIGN KEY ("document_id") REFERENCES "public"."documents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pdf_export_files_expires_idx" ON "pdf_export_files" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "pdf_exports_user_recent_idx" ON "pdf_exports" USING btree ("user_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "pdf_exports_queue_idx" ON "pdf_exports" USING btree ("created_at") WHERE status = 'queued';--> statement-breakpoint
CREATE INDEX "pdf_exports_expires_idx" ON "pdf_exports" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "pdf_exports_one_active_per_document" ON "pdf_exports" USING btree ("user_id","document_id") WHERE status in ('queued', 'running');