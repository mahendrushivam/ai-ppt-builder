CREATE TABLE "assets" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"mime_type" text NOT NULL,
	"byte_size" integer NOT NULL,
	"sha256" text NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"storage" text DEFAULT 'db' NOT NULL,
	"bytes" "bytea",
	"object_key" text,
	"source" text NOT NULL,
	"source_url" text,
	"attribution" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "assets_id_user_unique" UNIQUE("id","user_id"),
	CONSTRAINT "assets_user_sha256_unique" UNIQUE("user_id","sha256"),
	CONSTRAINT "assets_id_format" CHECK ("assets"."id" ~ '^asset_[a-z0-9]{16}$'),
	CONSTRAINT "assets_mime_valid" CHECK (mime_type in ('image/png', 'image/jpeg', 'image/webp', 'image/gif')),
	CONSTRAINT "assets_size_valid" CHECK (byte_size between 1 and 5242880),
	CONSTRAINT "assets_sha256_format" CHECK ("assets"."sha256" ~ '^[0-9a-f]{64}$'),
	CONSTRAINT "assets_dimensions_valid" CHECK ("assets"."width" between 1 and 20000 and "assets"."height" between 1 and 20000),
	CONSTRAINT "assets_storage_valid" CHECK ("assets"."storage" in ('db', 'object')),
	CONSTRAINT "assets_bytes_where_stored" CHECK (("assets"."storage" = 'db') = ("assets"."bytes" is not null) and ("assets"."storage" = 'object') = ("assets"."object_key" is not null)),
	CONSTRAINT "assets_bytes_match_size" CHECK ("assets"."bytes" is null or octet_length("assets"."bytes") = "assets"."byte_size"),
	CONSTRAINT "assets_source_valid" CHECK (source in ('upload', 'openverse')),
	CONSTRAINT "assets_source_url_when_imported" CHECK (("assets"."source" = 'upload') = ("assets"."source_url" is null)),
	CONSTRAINT "assets_source_url_https" CHECK ("assets"."source_url" is null or "assets"."source_url" ~ '^https://'),
	CONSTRAINT "assets_attribution_length" CHECK (char_length("assets"."attribution") <= 500)
);
--> statement-breakpoint
CREATE TABLE "document_assets" (
	"document_id" text NOT NULL,
	"asset_id" text NOT NULL,
	"user_id" uuid NOT NULL,
	CONSTRAINT "document_assets_document_id_asset_id_pk" PRIMARY KEY("document_id","asset_id")
);
--> statement-breakpoint
CREATE TABLE "documents" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"doc" jsonb NOT NULL,
	"doc_version" smallint DEFAULT 1 NOT NULL,
	"title" text GENERATED ALWAYS AS (doc ->> 'title') STORED NOT NULL,
	"version" integer DEFAULT 0 NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"created_with" text DEFAULT 'manual' NOT NULL,
	"last_edit_source" text DEFAULT 'manual' NOT NULL,
	"plain_text" text DEFAULT '' NOT NULL,
	"excerpt" text DEFAULT '' NOT NULL,
	"word_count" integer DEFAULT 0 NOT NULL,
	"page_estimate" smallint DEFAULT 1 NOT NULL,
	"stats" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"preview" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"search" "tsvector" GENERATED ALWAYS AS (to_tsvector('simple', coalesce(doc ->> 'title', '') || ' ' || plain_text)) STORED,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "documents_id_user_unique" UNIQUE("id","user_id"),
	CONSTRAINT "documents_id_format" CHECK ("documents"."id" ~ '^doc_[a-z0-9]{12}$'),
	CONSTRAINT "documents_doc_is_object" CHECK (jsonb_typeof("documents"."doc") = 'object'),
	CONSTRAINT "documents_doc_id_matches" CHECK ("documents"."doc" ->> 'id' = "documents"."id"),
	CONSTRAINT "documents_title_length" CHECK ("documents"."doc" ->> 'title' is not null and char_length(btrim("documents"."doc" ->> 'title')) between 1 and 200),
	CONSTRAINT "documents_doc_size" CHECK (octet_length(doc::text) <= 2000000),
	CONSTRAINT "documents_version_not_negative" CHECK ("documents"."version" >= 0),
	CONSTRAINT "documents_created_with_valid" CHECK (created_with in ('manual', 'ai')),
	CONSTRAINT "documents_last_edit_source_valid" CHECK (last_edit_source in ('manual', 'ai')),
	CONSTRAINT "documents_plain_text_size" CHECK (char_length("documents"."plain_text") <= 400000),
	CONSTRAINT "documents_excerpt_length" CHECK (char_length("documents"."excerpt") <= 300),
	CONSTRAINT "documents_counts_valid" CHECK ("documents"."word_count" >= 0 and "documents"."page_estimate" between 1 and 1000),
	CONSTRAINT "documents_stats_is_object" CHECK (jsonb_typeof("documents"."stats") = 'object'),
	CONSTRAINT "documents_preview_is_array" CHECK (jsonb_typeof("documents"."preview") = 'array')
);
--> statement-breakpoint
ALTER TABLE "assets" ADD CONSTRAINT "assets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_assets" ADD CONSTRAINT "document_assets_document_fk" FOREIGN KEY ("document_id","user_id") REFERENCES "public"."documents"("id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "document_assets" ADD CONSTRAINT "document_assets_asset_fk" FOREIGN KEY ("asset_id","user_id") REFERENCES "public"."assets"("id","user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "documents" ADD CONSTRAINT "documents_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "assets_user_recent_idx" ON "assets" USING btree ("user_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "document_assets_asset_idx" ON "document_assets" USING btree ("asset_id");--> statement-breakpoint
CREATE INDEX "documents_user_recent_idx" ON "documents" USING btree ("user_id","updated_at" DESC NULLS LAST,"id");--> statement-breakpoint
CREATE INDEX "documents_search_idx" ON "documents" USING gin ("search");