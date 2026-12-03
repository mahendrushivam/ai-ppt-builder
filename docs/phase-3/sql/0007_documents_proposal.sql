-- Phase 3 schema proposal: documents, the asset store and PDF export log (docs/phase-3/10 §6, 11 §4).
-- Applies on top of the app's real migrations drizzle/0000–0006. In P3-M1 / M4 / M6 it becomes Drizzle schema changes
-- in services/db/schema.ts + generated migrations.
-- Conventions kept from Phases 1–2: TEXT + CHECK instead of enums; JSON documents are untrusted and validated with zod
-- on every read; every user-owned row is scoped by user_id; log data expires after at most 7 days (decision D4).

-- 1. Documents (P3-M1). Same shape as `decks`: the whole document as JSON, an optimistic version, attribution.
CREATE TABLE documents (
  id text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  -- { id, title, settings: { pageSize, orientation, margins, header, footer, themeId }, content: <ProseMirror JSON>,
  --   createdAt, updatedAt }. Untrusted: validated with documentSchema (zod) on every read and write.
  doc jsonb NOT NULL,
  doc_version smallint NOT NULL DEFAULT 1,
  title text GENERATED ALWAYS AS (doc ->> 'title') STORED,
  version integer NOT NULL DEFAULT 0,
  created_by uuid REFERENCES users (id) ON DELETE SET NULL,
  updated_by uuid REFERENCES users (id) ON DELETE SET NULL,
  created_with text NOT NULL DEFAULT 'manual',
  last_edit_source text NOT NULL DEFAULT 'manual',
  -- Listing metadata. plain_text, excerpt and word_count are computed by the server from the validated document on
  -- every save, never taken from the browser. page_estimate needs layout, so it is the editor's measured page count:
  -- display-only, clamped, and replaced by the exact count after each PDF export.
  plain_text text NOT NULL DEFAULT '',
  excerpt text NOT NULL DEFAULT '',
  word_count integer NOT NULL DEFAULT 0,
  page_estimate smallint NOT NULL DEFAULT 1,
  -- 'simple' config: no stemming, so Hindi and other scripts are matched as typed.
  search tsvector GENERATED ALWAYS AS (to_tsvector('simple', coalesce(doc ->> 'title', '') || ' ' || plain_text)) STORED,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT documents_id_format CHECK (id ~ '^doc_[a-z0-9]{12}$'),
  CONSTRAINT documents_doc_is_object CHECK (jsonb_typeof(doc) = 'object'),
  CONSTRAINT documents_doc_id_matches CHECK (doc ->> 'id' = id),
  -- IS NOT NULL first: a CHECK whose expression is NULL passes, so a missing key would slip through.
  CONSTRAINT documents_title_length CHECK (doc ->> 'title' IS NOT NULL AND char_length(btrim(doc ->> 'title')) BETWEEN 1 AND 200),
  -- ~2 MB of JSON is roughly 300 pages of text. Images are assets referenced by id (the zod schema rejects inline data).
  CONSTRAINT documents_doc_size CHECK (octet_length(doc::text) <= 2000000),
  CONSTRAINT documents_version_not_negative CHECK (version >= 0),
  CONSTRAINT documents_created_with_valid CHECK (created_with IN ('manual', 'ai')),
  CONSTRAINT documents_last_edit_source_valid CHECK (last_edit_source IN ('manual', 'ai')),
  CONSTRAINT documents_plain_text_size CHECK (char_length(plain_text) <= 400000),
  CONSTRAINT documents_excerpt_length CHECK (char_length(excerpt) <= 300),
  CONSTRAINT documents_counts_valid CHECK (word_count >= 0 AND page_estimate BETWEEN 1 AND 1000),
  -- Lets document_assets prove that a document and an asset belong to the same user (composite foreign keys).
  CONSTRAINT documents_id_user_unique UNIQUE (id, user_id)
);
CREATE INDEX documents_user_recent_idx ON documents (user_id, updated_at DESC, id);
CREATE INDEX documents_search_idx ON documents USING gin (search);

-- 2. Assets (P3-M4): images uploaded or imported by a user, so documents open and print the same on any device and the
-- PDF renderer never fetches from the internet. Bytes live in Postgres for now; `storage = 'object'` is the later
-- move to S3 / R2 / Vercel Blob behind the same AssetStore interface.
CREATE TABLE assets (
  id text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  mime_type text NOT NULL,
  byte_size integer NOT NULL,
  sha256 text NOT NULL,
  width integer NOT NULL,
  height integer NOT NULL,
  storage text NOT NULL DEFAULT 'db',
  bytes bytea,
  object_key text,
  source text NOT NULL,
  source_url text,
  attribution text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT assets_id_format CHECK (id ~ '^asset_[a-z0-9]{16}$'),
  -- The type is sniffed from the bytes on upload, never taken from the file name or the browser's Content-Type.
  -- No SVG: it can carry script.
  CONSTRAINT assets_mime_valid CHECK (mime_type IN ('image/png', 'image/jpeg', 'image/webp', 'image/gif')),
  CONSTRAINT assets_size_valid CHECK (byte_size BETWEEN 1 AND 5242880),
  CONSTRAINT assets_sha256_format CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  CONSTRAINT assets_dimensions_valid CHECK (width BETWEEN 1 AND 20000 AND height BETWEEN 1 AND 20000),
  CONSTRAINT assets_storage_valid CHECK (storage IN ('db', 'object')),
  CONSTRAINT assets_bytes_where_stored CHECK ((storage = 'db') = (bytes IS NOT NULL) AND (storage = 'object') = (object_key IS NOT NULL)),
  CONSTRAINT assets_bytes_match_size CHECK (bytes IS NULL OR octet_length(bytes) = byte_size),
  CONSTRAINT assets_source_valid CHECK (source IN ('upload', 'openverse')),
  CONSTRAINT assets_source_url_when_imported CHECK ((source = 'upload') = (source_url IS NULL)),
  CONSTRAINT assets_source_url_https CHECK (source_url IS NULL OR source_url ~ '^https://'),
  CONSTRAINT assets_attribution_length CHECK (char_length(attribution) <= 500),
  CONSTRAINT assets_id_user_unique UNIQUE (id, user_id),
  -- The same file uploaded twice by one user is stored once.
  CONSTRAINT assets_user_sha256_unique UNIQUE (user_id, sha256)
);
CREATE INDEX assets_user_recent_idx ON assets (user_id, created_at DESC);

-- 3. Which assets each document uses (P3-M4). Rewritten by the server from the validated document on every save.
-- The composite keys make a cross-user reference impossible, even through a bug in the app.
CREATE TABLE document_assets (
  document_id text NOT NULL,
  asset_id text NOT NULL,
  user_id uuid NOT NULL,
  PRIMARY KEY (document_id, asset_id),
  FOREIGN KEY (document_id, user_id) REFERENCES documents (id, user_id) ON DELETE CASCADE,
  -- An asset that a document uses can't be deleted; unused ones are removed by the retention job after 24 h.
  -- Checked at commit, not RESTRICT: deleting an account must cascade through documents and assets in one statement,
  -- whichever order PostgreSQL cascades them in (M7 finding).
  FOREIGN KEY (asset_id, user_id) REFERENCES assets (id, user_id) ON DELETE NO ACTION DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX document_assets_asset_idx ON document_assets (asset_id);

-- 4. PDF exports (P3-M6), revised in P3-M0 for review 1's background worker (D37): the web server queues an export,
-- a worker claims it (FOR UPDATE SKIP LOCKED, like eval_runs), opens the print route with a short-lived print token,
-- and hands the file back through pdf_export_files, kept for at most 1 hour. The log row itself lives 7 days (D4).
CREATE TABLE pdf_exports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  document_id text REFERENCES documents (id) ON DELETE SET NULL,
  -- The version the worker rendered (the latest saved when it started); null until then.
  document_version integer,
  status text NOT NULL DEFAULT 'queued',
  -- { pages: "all" | "1-3", headerFooter, pageNumbers, bookmarks }. Untrusted: validated with zod on read.
  options jsonb NOT NULL DEFAULT '{}'::jsonb,
  page_count smallint,
  byte_size integer,
  duration_ms integer,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  heartbeat_at timestamptz,
  finished_at timestamptz,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '7 days',
  CONSTRAINT pdf_exports_status_valid CHECK (status IN ('queued', 'running', 'succeeded', 'failed', 'cancelled')),
  CONSTRAINT pdf_exports_started_when_claimed CHECK ((status = 'queued') = (started_at IS NULL)),
  CONSTRAINT pdf_exports_finished_when_done CHECK ((status IN ('queued', 'running')) = (finished_at IS NULL)),
  CONSTRAINT pdf_exports_version_when_claimed CHECK (status = 'queued' OR status = 'cancelled' OR document_version IS NOT NULL),
  CONSTRAINT pdf_exports_result_when_succeeded CHECK (status <> 'succeeded' OR (page_count IS NOT NULL AND byte_size IS NOT NULL
    AND page_count BETWEEN 1 AND 300 AND byte_size > 0)),
  CONSTRAINT pdf_exports_error_when_failed CHECK ((status = 'failed') = (error IS NOT NULL)),
  CONSTRAINT pdf_exports_error_length CHECK (char_length(error) <= 500),
  CONSTRAINT pdf_exports_options_is_object CHECK (jsonb_typeof(options) = 'object'),
  CONSTRAINT pdf_exports_version_not_negative CHECK (document_version >= 0),
  CONSTRAINT pdf_exports_retention_max CHECK (expires_at <= created_at + interval '7 days')
);
CREATE INDEX pdf_exports_user_recent_idx ON pdf_exports (user_id, created_at DESC);
CREATE INDEX pdf_exports_queue_idx ON pdf_exports (created_at) WHERE status = 'queued';
CREATE INDEX pdf_exports_expires_idx ON pdf_exports (expires_at);
-- One export at a time per user and document: pressing Export twice joins the running one.
CREATE UNIQUE INDEX pdf_exports_one_active_per_document ON pdf_exports (user_id, document_id) WHERE status IN ('queued', 'running');

-- The finished file, for the browser to download. Separate from the log so listing exports never reads bytes, and
-- kept for at most an hour: the retention job deletes expired files (the log row stays).
CREATE TABLE pdf_export_files (
  export_id uuid PRIMARY KEY REFERENCES pdf_exports (id) ON DELETE CASCADE,
  bytes bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '1 hour',
  -- ~300 pages with images stays well under this (the M0 spike: 169 pages, 150 charts = 4.4 MB).
  CONSTRAINT pdf_export_files_size CHECK (octet_length(bytes) BETWEEN 1 AND 52428800),
  CONSTRAINT pdf_export_files_is_pdf CHECK (substring(bytes from 1 for 5) = '\x255044462d'::bytea),
  CONSTRAINT pdf_export_files_retention_max CHECK (expires_at <= created_at + interval '1 hour')
);
CREATE INDEX pdf_export_files_expires_idx ON pdf_export_files (expires_at);
