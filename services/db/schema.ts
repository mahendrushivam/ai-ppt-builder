import { sql } from "drizzle-orm";
import { check, customType, foreignKey, index, integer, jsonb, pgTable, primaryKey, smallint, text, timestamp, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";

/*
 * Phase 1 database schema (docs/phase-1/04-phase-1-plan.md §3).
 *
 * - Decks and AI data are stored as JSON documents and treated as untrusted: every read is
 *   validated with zod (`./documents.ts`) before the app uses it.
 * - AI data (runs and steps) is kept for at most 7 days. The database enforces this, not
 *   only the app: `expires_at` defaults to now + 7 days and may never be later than that.
 *
 * This file is also read by drizzle-kit, so it must not import `server-only` or `@/` paths.
 */

/** Upper bound on how long AI data may be kept (decision D4). */
export const AI_DATA_RETENTION = "7 days";
/** Largest step dump accepted, in bytes of JSON text, so one bad step can't bloat the table. */
export const MAX_STEP_DUMP_BYTES = 65536;

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const aiExpiresAt = () =>
  timestamp("expires_at", { withTimezone: true })
    .notNull()
    .default(sql.raw(`now() + interval '${AI_DATA_RETENTION}'`));

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Stored lower-cased and trimmed, so sign-in is case-insensitive. */
    email: text("email").notNull().unique(),
    name: text("name").notNull(),
    /** scrypt hash with its salt and parameters (M2). Never returned to the browser. */
    passwordHash: text("password_hash").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    check("users_email_normalized", sql`${t.email} = lower(btrim(${t.email})) and ${t.email} like '%_@_%'`),
    check("users_email_length", sql`char_length(${t.email}) <= 254`),
    check("users_name_length", sql`char_length(btrim(${t.name})) between 1 and 80`),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** SHA-256 of the cookie token (hex). The token itself is never stored. */
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    check("sessions_token_hash_format", sql`${t.tokenHash} ~ '^[0-9a-f]{64}$'`),
    check("sessions_expiry_after_creation", sql`${t.expiresAt} > ${t.createdAt}`),
    index("sessions_user_idx").on(t.userId),
    index("sessions_expires_idx").on(t.expiresAt),
  ],
);

/** Who made a change: the user by hand, or the AI (chat or generation). */
export const EDIT_SOURCES = ["manual", "ai"] as const;

export const decks = pgTable(
  "decks",
  {
    /** The app's own deck id (`createId("deck")`), so ids stay stable between browser and server. */
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** The whole `Deck` as JSON. Untrusted: validated with `deckSchema` on every read. */
    doc: jsonb("doc").notNull(),
    /** Shape version of `doc`, for future migrations. 2 = the current `Deck` (column split in percent). */
    docVersion: smallint("doc_version").notNull().default(2),
    /** Copied from `doc` by the database, so listings never need to parse whole documents. */
    title: text("title")
      .notNull()
      .generatedAlwaysAs(sql`doc ->> 'title'`),
    /** Incremented on every saved change; writes must name the version they were based on (M3). */
    version: integer("version").notNull().default(0),
    /**
     * Who created and who last saved the deck (set by the server from the session). Today that is
     * always the owner; the columns are ready for shared decks. A deleted account leaves the deck
     * with "former member" (null) instead of deleting someone else's work.
     */
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
    /** Started blank ("manual") or from an AI prompt ("ai"). */
    createdWith: text("created_with", { enum: EDIT_SOURCES }).notNull().default("manual"),
    /** Whether the latest saved change was made by hand or by the AI. */
    lastEditSource: text("last_edit_source", { enum: EDIT_SOURCES }).notNull().default("manual"),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("decks_id_format", sql`${t.id} ~ '^deck_[a-z0-9]{12}$'`),
    check("decks_doc_is_object", sql`jsonb_typeof(${t.doc}) = 'object'`),
    check("decks_doc_id_matches", sql`${t.doc} ->> 'id' = ${t.id}`),
    check("decks_version_not_negative", sql`${t.version} >= 0`),
    check("decks_created_with_valid", sql.raw(`created_with in (${EDIT_SOURCES.map((v) => `'${v}'`).join(", ")})`)),
    check("decks_last_edit_source_valid", sql.raw(`last_edit_source in (${EDIT_SOURCES.map((v) => `'${v}'`).join(", ")})`)),
    index("decks_user_recent_idx").on(t.userId, t.updatedAt.desc()),
  ],
);

export const AI_RUN_KINDS = ["outline", "generate", "chat"] as const;
export const AI_RUN_STATUSES = ["running", "succeeded", "partial", "failed", "cancelled"] as const;

export const aiRuns = pgTable(
  "ai_runs",
  {
    /** Chosen by the browser, so a retried request can't create a second run (M5). */
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Empty for an outline drafted before its deck exists. Deleting a deck deletes its AI data. */
    deckId: text("deck_id").references(() => decks.id, { onDelete: "cascade" }),
    /**
     * The presentation the browser said the run is for (M6). A new presentation is only saved when its
     * outline is approved, so its outline run is linked (`deck_id`) when the deck is first saved.
     */
    plannedDeckId: text("planned_deck_id"),
    kind: text("kind", { enum: AI_RUN_KINDS }).notNull(),
    status: text("status", { enum: AI_RUN_STATUSES }).notNull().default("running"),
    /** The validated request body without the deck snapshot. Untrusted on read. */
    request: jsonb("request").notNull(),
    createdAt: createdAt(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    expiresAt: aiExpiresAt(),
  },
  (t) => [
    check("ai_runs_kind_valid", sql.raw(`kind in (${AI_RUN_KINDS.map((k) => `'${k}'`).join(", ")})`)),
    check("ai_runs_status_valid", sql.raw(`status in (${AI_RUN_STATUSES.map((s) => `'${s}'`).join(", ")})`)),
    check("ai_runs_finished_when_done", sql`(${t.status} = 'running') = (${t.finishedAt} is null)`),
    check("ai_runs_retention_max", sql.raw(`expires_at <= created_at + interval '${AI_DATA_RETENTION}'`)),
    index("ai_runs_user_recent_idx").on(t.userId, t.createdAt.desc()),
    index("ai_runs_deck_recent_idx").on(t.deckId, t.createdAt.desc()),
    index("ai_runs_planned_deck_idx").on(t.userId, t.plannedDeckId).where(sql`${t.deckId} is null and ${t.plannedDeckId} is not null`),
    index("ai_runs_expires_idx").on(t.expiresAt),
  ],
);

export const AI_STEP_KINDS = ["outline_draft", "slide_generate", "chat_round", "tool_call", "image_resolve"] as const;
export const AI_STEP_STATUSES = ["running", "succeeded", "failed", "skipped"] as const;

export const aiSteps = pgTable(
  "ai_steps",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    runId: uuid("run_id")
      .notNull()
      .references(() => aiRuns.id, { onDelete: "cascade" }),
    /** Execution order within the run. */
    seq: integer("seq").notNull(),
    kind: text("kind", { enum: AI_STEP_KINDS }).notNull(),
    status: text("status", { enum: AI_STEP_STATUSES }).notNull(),
    /** Everything about the step as one JSON document (decision D4). Untrusted on read. */
    dump: jsonb("dump").notNull(),
    createdAt: createdAt(),
    expiresAt: aiExpiresAt(),
  },
  (t) => [
    unique("ai_steps_run_seq_unique").on(t.runId, t.seq),
    check("ai_steps_seq_not_negative", sql`${t.seq} >= 0`),
    check("ai_steps_kind_valid", sql.raw(`kind in (${AI_STEP_KINDS.map((k) => `'${k}'`).join(", ")})`)),
    check("ai_steps_status_valid", sql.raw(`status in (${AI_STEP_STATUSES.map((s) => `'${s}'`).join(", ")})`)),
    check("ai_steps_dump_is_object", sql`jsonb_typeof(${t.dump}) = 'object'`),
    check("ai_steps_dump_size", sql.raw(`octet_length(dump::text) <= ${MAX_STEP_DUMP_BYTES}`)),
    check("ai_steps_retention_max", sql.raw(`expires_at <= created_at + interval '${AI_DATA_RETENTION}'`)),
    index("ai_steps_expires_idx").on(t.expiresAt),
  ],
);

/** The AI providers a user can configure (Phase 2; the same ids as services/ai/providers/config.ts). */
export const AI_PROVIDER_IDS = ["sarvam", "groq", "gemini"] as const;
const MODEL_KEY_CHECK = `'^(${AI_PROVIDER_IDS.join("|")}):[A-Za-z0-9._/-]{1,100}$'`;

/**
 * A user's AI settings (Phase 2, M3b): the model the chooser starts from, and per-provider model lists that replace
 * the environment's for this user. Keys are in `user_ai_keys`, never here.
 */
export const userAiSettings = pgTable(
  "user_ai_settings",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    /** "provider:model", or null for the server's default. Checked against the user's configuration when read. */
    defaultModel: text("default_model"),
    /** `{ groq: { models: [...], fallbackModels: [...] } }`. Untrusted: validated with zod on every read. */
    providers: jsonb("providers").notNull().default(sql`'{}'::jsonb`),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("user_ai_settings_default_model_format", sql.raw(`default_model is null or default_model ~ ${MODEL_KEY_CHECK}`)),
    check("user_ai_settings_providers_is_object", sql`jsonb_typeof(${t.providers}) = 'object'`),
  ],
);

/**
 * A user's own API key for one provider, encrypted with AES-256-GCM (services/ai/providers/secrets.ts). The
 * ciphertext is bound to the user and provider. Only the last 4 characters are ever shown; the key itself never
 * leaves the server.
 */
export const userAiKeys = pgTable(
  "user_ai_keys",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    provider: text("provider", { enum: AI_PROVIDER_IDS }).notNull(),
    /** "v1:" + base64(iv ‖ auth tag ‖ ciphertext). */
    encryptedKey: text("encrypted_key").notNull(),
    last4: text("last4").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.provider] }),
    check("user_ai_keys_provider_valid", sql.raw(`provider in (${AI_PROVIDER_IDS.map((id) => `'${id}'`).join(", ")})`)),
    check("user_ai_keys_encrypted_format", sql`${t.encryptedKey} ~ '^v1:[A-Za-z0-9+/]+={0,2}$'`),
    check("user_ai_keys_last4_length", sql`char_length(${t.last4}) between 1 and 4`),
  ],
);

export const EVAL_RUN_MODES = ["mock", "live"] as const;
/** Largest results document accepted, in bytes of JSON text (21 cases × a few models × repeats, with outputs). */
export const MAX_EVAL_RESULTS_BYTES = 8_000_000;

export const EVAL_RUN_STATUSES = ["queued", "running", "succeeded", "failed", "cancelled", "interrupted"] as const;
export const EVAL_RUN_SOURCES = ["cli", "dashboard"] as const;

/**
 * One evaluation run (Phase 2, M4; M6 added runs started from the dashboard): which judges and models, a per-model
 * summary, and every case result with its output. Synthetic inputs only, so no expiry. Read by the evaluation
 * dashboard; untrusted, validated on read.
 *
 * A dashboard run is a job: queued → running → succeeded | failed | cancelled, or `interrupted` when the process
 * running it stopped (its heartbeat went stale). Results are appended while it runs; the summary is written at the
 * end. At most one queued or running run per user (a partial unique index); at most 3 run at once (the worker).
 */
export const evalRuns = pgTable(
  "eval_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    createdAt: createdAt(),
    mode: text("mode", { enum: EVAL_RUN_MODES }).notNull(),
    judgeModel: text("judge_model").notNull(),
    altJudgeModel: text("alt_judge_model").notNull(),
    /** Null until the run has finished. */
    summary: jsonb("summary"),
    results: jsonb("results").notNull().default(sql`'[]'::jsonb`),
    status: text("status", { enum: EVAL_RUN_STATUSES }).notNull().default("succeeded"),
    source: text("source", { enum: EVAL_RUN_SOURCES }).notNull().default("cli"),
    /** Who started it from the dashboard; null for `npm run eval` and for deleted accounts. */
    triggeredBy: uuid("triggered_by").references(() => users.id, { onDelete: "set null" }),
    /** The app's commit when the run started, so results can be tied to a version of the prompts. */
    gitSha: text("git_sha"),
    /** What was asked for: models, cases and repeats. */
    config: jsonb("config"),
    progressDone: integer("progress_done").notNull().default(0),
    progressTotal: integer("progress_total").notNull().default(0),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    /** Refreshed while running; a stale heartbeat means the process running it stopped. */
    heartbeatAt: timestamp("heartbeat_at", { withTimezone: true }),
    error: text("error"),
  },
  (t) => [
    check("eval_runs_mode_valid", sql.raw(`mode in (${EVAL_RUN_MODES.map((mode) => `'${mode}'`).join(", ")})`)),
    check("eval_runs_judges_format", sql.raw(`judge_model ~ ${MODEL_KEY_CHECK} and alt_judge_model ~ ${MODEL_KEY_CHECK}`)),
    check("eval_runs_summary_is_object", sql`jsonb_typeof(${t.summary}) = 'object'`),
    check("eval_runs_results_is_array", sql`jsonb_typeof(${t.results}) = 'array'`),
    check("eval_runs_results_size", sql.raw(`octet_length(results::text) <= ${MAX_EVAL_RESULTS_BYTES}`)),
    check("eval_runs_status_valid", sql.raw(`status in (${EVAL_RUN_STATUSES.map((status) => `'${status}'`).join(", ")})`)),
    check("eval_runs_source_valid", sql.raw(`source in (${EVAL_RUN_SOURCES.map((source) => `'${source}'`).join(", ")})`)),
    check("eval_runs_summary_when_succeeded", sql`${t.status} <> 'succeeded' or ${t.summary} is not null`),
    check("eval_runs_git_sha_format", sql`${t.gitSha} is null or ${t.gitSha} ~ '^[0-9a-f]{7,40}$'`),
    check("eval_runs_config_is_object", sql`jsonb_typeof(${t.config}) = 'object'`),
    check("eval_runs_progress_valid", sql`${t.progressDone} >= 0 and ${t.progressDone} <= ${t.progressTotal} and ${t.progressTotal} <= 1000`),
    check("eval_runs_error_length", sql`char_length(${t.error}) <= 500`),
    index("eval_runs_recent_idx").on(t.createdAt.desc()),
    index("eval_runs_queue_idx").on(t.status, t.createdAt),
    uniqueIndex("eval_runs_one_active_per_user").on(t.triggeredBy).where(sql`status in ('queued', 'running')`),
  ],
);

export type UserRow = typeof users.$inferSelect;
export type SessionRow = typeof sessions.$inferSelect;
export type DeckRow = typeof decks.$inferSelect;
export type AiRunRow = typeof aiRuns.$inferSelect;
export type AiStepRow = typeof aiSteps.$inferSelect;
export type UserAiSettingsRow = typeof userAiSettings.$inferSelect;
export type UserAiKeyRow = typeof userAiKeys.$inferSelect;
export type EvalRunRow = typeof evalRuns.$inferSelect;

// ---------------------------------------------------------------------------------------------------------------------
// Phase 3: documents (docs/phase-3/10-phase-3-plan.md §7, tested DDL in docs/phase-3/sql/)
// ---------------------------------------------------------------------------------------------------------------------

/** Postgres full-text vector; only ever written by the database (a generated column). */
const tsvector = customType<{ data: string }>({ dataType: () => "tsvector" });
const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });

/** Largest document JSON accepted, in bytes (about 300 pages of text; images are assets, never inline). */
export const MAX_DOCUMENT_JSON_BYTES = 2_000_000;

/**
 * A document (P3-M1): the whole document as JSON, validated with `documentSchema` on every read and write, an
 * optimistic version, attribution, and listing data the server derives from the validated document on every save.
 */
export const documents = pgTable(
  "documents",
  {
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    doc: jsonb("doc").notNull(),
    docVersion: smallint("doc_version").notNull().default(1),
    title: text("title")
      .notNull()
      .generatedAlwaysAs(sql`doc ->> 'title'`),
    version: integer("version").notNull().default(0),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
    createdWith: text("created_with", { enum: EDIT_SOURCES }).notNull().default("manual"),
    lastEditSource: text("last_edit_source", { enum: EDIT_SOURCES }).notNull().default("manual"),
    /** Derived by the server on save: search text, the list's excerpt and counts, the thumbnail's first blocks. */
    plainText: text("plain_text").notNull().default(""),
    excerpt: text("excerpt").notNull().default(""),
    wordCount: integer("word_count").notNull().default(0),
    /** The editor's measured page count: display only (the limit is checked on the server's own estimate, D42). */
    pageEstimate: smallint("page_estimate").notNull().default(1),
    stats: jsonb("stats").notNull().default(sql`'{}'::jsonb`),
    preview: jsonb("preview").notNull().default(sql`'[]'::jsonb`),
    search: tsvector("search").generatedAlwaysAs(sql`to_tsvector('simple', coalesce(doc ->> 'title', '') || ' ' || plain_text)`),
    createdAt: createdAt(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("documents_id_format", sql`${t.id} ~ '^doc_[a-z0-9]{12}$'`),
    check("documents_doc_is_object", sql`jsonb_typeof(${t.doc}) = 'object'`),
    check("documents_doc_id_matches", sql`${t.doc} ->> 'id' = ${t.id}`),
    check("documents_title_length", sql`${t.doc} ->> 'title' is not null and char_length(btrim(${t.doc} ->> 'title')) between 1 and 200`),
    check("documents_doc_size", sql.raw(`octet_length(doc::text) <= ${MAX_DOCUMENT_JSON_BYTES}`)),
    check("documents_version_not_negative", sql`${t.version} >= 0`),
    check("documents_created_with_valid", sql.raw(`created_with in (${EDIT_SOURCES.map((v) => `'${v}'`).join(", ")})`)),
    check("documents_last_edit_source_valid", sql.raw(`last_edit_source in (${EDIT_SOURCES.map((v) => `'${v}'`).join(", ")})`)),
    check("documents_plain_text_size", sql`char_length(${t.plainText}) <= 400000`),
    check("documents_excerpt_length", sql`char_length(${t.excerpt}) <= 300`),
    check("documents_counts_valid", sql`${t.wordCount} >= 0 and ${t.pageEstimate} between 1 and 1000`),
    check("documents_stats_is_object", sql`jsonb_typeof(${t.stats}) = 'object'`),
    check("documents_preview_is_array", sql`jsonb_typeof(${t.preview}) = 'array'`),
    unique("documents_id_user_unique").on(t.id, t.userId),
    index("documents_user_recent_idx").on(t.userId, t.updatedAt.desc(), t.id),
    index("documents_search_idx").using("gin", t.search),
  ],
);

export const ASSET_MIME_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"] as const;
export const ASSET_SOURCES = ["upload", "openverse"] as const;
/** Largest image accepted, in bytes. */
export const MAX_ASSET_BYTES = 5 * 1024 * 1024;

/**
 * An image uploaded or imported by a user (P3-M4). Bytes in the database (review 3); `storage = 'object'` is the later
 * move to object storage. The type is sniffed from the bytes on upload, never taken from the browser.
 */
export const assets = pgTable(
  "assets",
  {
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    mimeType: text("mime_type", { enum: ASSET_MIME_TYPES }).notNull(),
    byteSize: integer("byte_size").notNull(),
    sha256: text("sha256").notNull(),
    width: integer("width").notNull(),
    height: integer("height").notNull(),
    storage: text("storage", { enum: ["db", "object"] }).notNull().default("db"),
    bytes: bytea("bytes"),
    objectKey: text("object_key"),
    source: text("source", { enum: ASSET_SOURCES }).notNull(),
    sourceUrl: text("source_url"),
    attribution: text("attribution").notNull().default(""),
    createdAt: createdAt(),
  },
  (t) => [
    check("assets_id_format", sql`${t.id} ~ '^asset_[a-z0-9]{16}$'`),
    check("assets_mime_valid", sql.raw(`mime_type in (${ASSET_MIME_TYPES.map((v) => `'${v}'`).join(", ")})`)),
    check("assets_size_valid", sql.raw(`byte_size between 1 and ${MAX_ASSET_BYTES}`)),
    check("assets_sha256_format", sql`${t.sha256} ~ '^[0-9a-f]{64}$'`),
    check("assets_dimensions_valid", sql`${t.width} between 1 and 20000 and ${t.height} between 1 and 20000`),
    check("assets_storage_valid", sql`${t.storage} in ('db', 'object')`),
    check("assets_bytes_where_stored", sql`(${t.storage} = 'db') = (${t.bytes} is not null) and (${t.storage} = 'object') = (${t.objectKey} is not null)`),
    check("assets_bytes_match_size", sql`${t.bytes} is null or octet_length(${t.bytes}) = ${t.byteSize}`),
    check("assets_source_valid", sql.raw(`source in (${ASSET_SOURCES.map((v) => `'${v}'`).join(", ")})`)),
    check("assets_source_url_when_imported", sql`(${t.source} = 'upload') = (${t.sourceUrl} is null)`),
    check("assets_source_url_https", sql`${t.sourceUrl} is null or ${t.sourceUrl} ~ '^https://'`),
    check("assets_attribution_length", sql`char_length(${t.attribution}) <= 500`),
    unique("assets_id_user_unique").on(t.id, t.userId),
    unique("assets_user_sha256_unique").on(t.userId, t.sha256),
    index("assets_user_recent_idx").on(t.userId, t.createdAt.desc()),
  ],
);

/**
 * Which assets each document uses, rewritten from the validated document on every save. The composite foreign keys
 * make a cross-user reference impossible, and a used asset can't be deleted.
 */
export const documentAssets = pgTable(
  "document_assets",
  {
    documentId: text("document_id").notNull(),
    assetId: text("asset_id").notNull(),
    userId: uuid("user_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.documentId, t.assetId] }),
    foreignKey({ columns: [t.documentId, t.userId], foreignColumns: [documents.id, documents.userId], name: "document_assets_document_fk" }).onDelete("cascade"),
    // DEFERRABLE INITIALLY DEFERRED, checked at commit (M7 finding): deleting an account cascades to its assets before
    // its documents' links, which RESTRICT or plain NO ACTION refuses part-way. Deleting an image a document still uses
    // on its own is still refused. drizzle-kit does not model DEFERRABLE: it is set in drizzle/0009 by hand, so keep
    // it if this constraint is ever regenerated.
    foreignKey({ columns: [t.assetId, t.userId], foreignColumns: [assets.id, assets.userId], name: "document_assets_asset_fk" }).onDelete("no action"),
    index("document_assets_asset_idx").on(t.assetId),
  ],
);

export type DocumentRow = typeof documents.$inferSelect;
export type AssetRow = typeof assets.$inferSelect;

export const PDF_EXPORT_STATUSES = ["queued", "running", "succeeded", "failed", "cancelled"] as const;
/** Largest PDF kept for download (M0: 169 pages with 150 charts = 4.4 MB). */
export const MAX_PDF_BYTES = 52_428_800;

/**
 * PDF exports (P3-M6, D37/D39): a queue the background worker claims from (FOR UPDATE SKIP LOCKED), and the log of
 * exports for the rate limit and failures. Kept 7 days (D4); the file itself lives in pdf_export_files for an hour.
 */
export const pdfExports = pgTable(
  "pdf_exports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    documentId: text("document_id").references(() => documents.id, { onDelete: "set null" }),
    /** The version the worker rendered (the latest saved when it started). */
    documentVersion: integer("document_version"),
    status: text("status", { enum: PDF_EXPORT_STATUSES }).notNull().default("queued"),
    /** `{ bookmarks }`. Untrusted: validated with zod on read. */
    options: jsonb("options").notNull().default(sql`'{}'::jsonb`),
    pageCount: smallint("page_count"),
    byteSize: integer("byte_size"),
    durationMs: integer("duration_ms"),
    error: text("error"),
    createdAt: createdAt(),
    startedAt: timestamp("started_at", { withTimezone: true }),
    heartbeatAt: timestamp("heartbeat_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    expiresAt: aiExpiresAt(),
  },
  (t) => [
    check("pdf_exports_status_valid", sql.raw(`status in (${PDF_EXPORT_STATUSES.map((v) => `'${v}'`).join(", ")})`)),
    check("pdf_exports_started_when_claimed", sql`(${t.status} = 'queued') = (${t.startedAt} is null)`),
    check("pdf_exports_finished_when_done", sql`(${t.status} in ('queued', 'running')) = (${t.finishedAt} is null)`),
    check("pdf_exports_version_when_claimed", sql`${t.status} in ('queued', 'cancelled') or ${t.documentVersion} is not null`),
    check("pdf_exports_result_when_succeeded", sql`${t.status} <> 'succeeded' or (${t.pageCount} is not null and ${t.byteSize} is not null and ${t.pageCount} between 1 and 300 and ${t.byteSize} > 0)`),
    check("pdf_exports_error_when_failed", sql`(${t.status} = 'failed') = (${t.error} is not null)`),
    check("pdf_exports_error_length", sql`char_length(${t.error}) <= 500`),
    check("pdf_exports_options_is_object", sql`jsonb_typeof(${t.options}) = 'object'`),
    check("pdf_exports_version_not_negative", sql`${t.documentVersion} >= 0`),
    check("pdf_exports_retention_max", sql.raw(`expires_at <= created_at + interval '${AI_DATA_RETENTION}'`)),
    index("pdf_exports_user_recent_idx").on(t.userId, t.createdAt.desc()),
    index("pdf_exports_queue_idx").on(t.createdAt).where(sql`status = 'queued'`),
    index("pdf_exports_expires_idx").on(t.expiresAt),
    uniqueIndex("pdf_exports_one_active_per_document").on(t.userId, t.documentId).where(sql`status in ('queued', 'running')`),
  ],
);

/** The finished PDF, for the browser to download; kept at most an hour (the retention job deletes it). */
export const pdfExportFiles = pgTable(
  "pdf_export_files",
  {
    exportId: uuid("export_id")
      .primaryKey()
      .references(() => pdfExports.id, { onDelete: "cascade" }),
    bytes: bytea("bytes").notNull(),
    createdAt: createdAt(),
    expiresAt: timestamp("expires_at", { withTimezone: true })
      .notNull()
      .default(sql`now() + interval '1 hour'`),
  },
  (t) => [
    check("pdf_export_files_size", sql.raw(`octet_length(bytes) between 1 and ${MAX_PDF_BYTES}`)),
    check("pdf_export_files_is_pdf", sql`substring(${t.bytes} from 1 for 5) = '\\x255044462d'::bytea`),
    check("pdf_export_files_retention_max", sql`${t.expiresAt} <= ${t.createdAt} + interval '1 hour'`),
    index("pdf_export_files_expires_idx").on(t.expiresAt),
  ],
);
