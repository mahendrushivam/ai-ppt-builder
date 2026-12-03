import "server-only";
import type { JSONContent } from "@tiptap/core";
import { and, asc, desc, eq, inArray, notInArray, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { DOCUMENT_LIMITS, DOCUMENTS_PAGE_SIZE } from "@/features/documents/limits";
import { checkContent, parseDocument } from "@/features/documents/schema";
import type { Doc, DocumentStats, DocumentSummary } from "@/features/documents/types";
import { deriveDocument, exceedsPageLimit } from "@/features/documents/utils/derive";
import type { Database } from "./client";
import { assets, documentAssets, documents, type EDIT_SOURCES, users } from "./schema";

/*
 * Documents saved per user (P3-M1). Like decks: every query is scoped by user_id (another user's document looks
 * missing), documents are validated on every read and write, and saves are whole documents with optimistic versions.
 * Unlike decks, the list returns metadata and a small preview, paged and searched on the server (D34).
 */

type EditSource = (typeof EDIT_SOURCES)[number];
export type Person = { id: string; name: string };
export type StoredDocument = { document: Doc; version: number };

export type SaveDocumentResult =
  | { ok: true; version: number }
  | { ok: false; reason: "conflict"; current: StoredDocument | null }
  | { ok: false; reason: "not_found" }
  | { ok: false; reason: "too_long"; message: string }
  | { ok: false; reason: "unknown_images"; assetIds: string[] };

export type ListOptions = { q?: string; sort?: "edited" | "created" | "name"; offset?: number; limit?: number };
export type DocumentList = { items: DocumentSummary[]; total: number; nextOffset: number | null };

function readDocument(row: { id: string; doc: unknown }): Doc | null {
  const parsed = parseDocument(row.doc);
  if (!parsed.ok || parsed.doc.id !== row.id) {
    console.error(`Skipped an invalid document row ${row.id}:`, parsed.ok ? "id mismatch" : parsed.message);
    return null;
  }
  return parsed.doc;
}

/** Words from a search box as a prefix query: letters and digits only, so no tsquery syntax gets through. */
export function searchQuery(q: string): string | null {
  const words = q.normalize("NFKC").match(/[\p{L}\p{M}\p{N}]+/gu)?.slice(0, 8) ?? [];
  return words.length ? words.map((word) => `${word.toLowerCase()}:*`).join(" & ") : null;
}

export async function listDocuments(db: Database, userId: string, options: ListOptions = {}): Promise<DocumentList> {
  const limit = Math.min(Math.max(options.limit ?? DOCUMENTS_PAGE_SIZE, 1), 50);
  const offset = Math.max(options.offset ?? 0, 0);
  const query = options.q ? searchQuery(options.q) : null;
  const where = and(eq(documents.userId, userId), query ? sql`${documents.search} @@ to_tsquery('simple', ${query})` : undefined);
  const order =
    options.sort === "name" ? [asc(sql`lower(${documents.title})`), asc(documents.id)] : options.sort === "created" ? [desc(documents.createdAt), desc(documents.id)] : [desc(documents.updatedAt), desc(documents.id)];
  const creator = alias(users, "creator");
  const rows = await db
    .select({
      id: documents.id,
      title: documents.title,
      excerpt: documents.excerpt,
      wordCount: documents.wordCount,
      pageEstimate: documents.pageEstimate,
      stats: documents.stats,
      preview: documents.preview,
      version: documents.version,
      createdAt: documents.createdAt,
      updatedAt: documents.updatedAt,
      createdBy: documents.createdBy,
      creatorName: creator.name,
      total: sql<number>`count(*) over ()`.mapWith(Number),
    })
    .from(documents)
    .leftJoin(creator, eq(creator.id, documents.createdBy))
    .where(where)
    .orderBy(...order)
    .limit(limit)
    .offset(offset);

  const items = rows.map((row): DocumentSummary => {
    // The preview is JSON from the database: untrusted, checked like a document.
    const preview = checkContent({ type: "doc", content: row.preview });
    return {
      id: row.id,
      title: row.title,
      excerpt: row.excerpt,
      wordCount: row.wordCount,
      pageEstimate: row.pageEstimate,
      stats: row.stats as DocumentStats,
      preview: preview.ok ? (preview.content.content ?? []) : [],
      version: row.version,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      createdBy: row.createdBy && row.creatorName !== null ? { id: row.createdBy, name: row.creatorName } : null,
    };
  });
  const total = rows[0]?.total ?? (offset > 0 ? (await countDocuments(db, userId)) : 0);
  return { items, total, nextOffset: offset + items.length < total ? offset + items.length : null };
}

export async function countDocuments(db: Database, userId: string): Promise<number> {
  const [row] = await db.select({ count: sql<number>`count(*)`.mapWith(Number) }).from(documents).where(eq(documents.userId, userId));
  return row?.count ?? 0;
}

export async function getDocument(db: Database, userId: string, documentId: string): Promise<StoredDocument | null> {
  const [row] = await db
    .select({ id: documents.id, doc: documents.doc, version: documents.version })
    .from(documents)
    .where(and(eq(documents.id, documentId), eq(documents.userId, userId)))
    .limit(1);
  if (!row) return null;
  const document = readDocument(row);
  return document ? { document, version: row.version } : null;
}

/** Columns derived from a validated document (never from the browser), plus the editor's page count hint. */
function derivedColumns(document: Doc, pageHint: number | undefined) {
  const derived = deriveDocument(document.content as JSONContent);
  return {
    derived,
    columns: {
      plainText: derived.plainText,
      excerpt: derived.excerpt,
      wordCount: derived.wordCount,
      stats: derived.stats,
      preview: derived.preview,
      pageEstimate: Math.min(1000, Math.max(1, Math.round(pageHint ?? derived.minimumPages))),
    },
  };
}

async function unknownAssets(db: Database, userId: string, assetIds: string[]): Promise<string[]> {
  if (!assetIds.length) return [];
  const owned = await db.select({ id: assets.id }).from(assets).where(and(eq(assets.userId, userId), inArray(assets.id, assetIds)));
  const ownedIds = new Set(owned.map((row) => row.id));
  return assetIds.filter((id) => !ownedIds.has(id));
}

const tooLong = (minimumPages: number) => ({
  ok: false as const,
  reason: "too_long" as const,
  message: `Documents can have up to ${DOCUMENT_LIMITS.pages} pages; this one has at least ${minimumPages}.`,
});

/** Creates a document (version 0). `document` must already be validated. False when the id is taken. */
export async function createDocument(db: Database, by: Person, document: Doc, source: EditSource = "manual"): Promise<SaveDocumentResult> {
  const { derived, columns } = derivedColumns(document, undefined);
  if (exceedsPageLimit(derived)) return tooLong(derived.minimumPages);
  const missing = await unknownAssets(db, by.id, derived.assetIds);
  if (missing.length) return { ok: false, reason: "unknown_images", assetIds: missing };
  return db.transaction(async (tx) => {
    const [created] = await tx
      .insert(documents)
      .values({ id: document.id, userId: by.id, doc: document, createdBy: by.id, updatedBy: by.id, createdWith: source, lastEditSource: source, ...columns })
      .onConflictDoNothing({ target: documents.id })
      .returning({ version: documents.version });
    if (!created) return { ok: false, reason: "conflict", current: await getDocument(tx as unknown as Database, by.id, document.id) };
    if (derived.assetIds.length) await tx.insert(documentAssets).values(derived.assetIds.map((assetId) => ({ documentId: document.id, assetId, userId: by.id })));
    return { ok: true, version: created.version };
  });
}

/**
 * Saves a new version if the document is still at `baseVersion` (409 otherwise, with the saved copy), rewriting the
 * list of images it uses in the same transaction. Refused when it uses images that aren't the user's, or is longer
 * than the page limit by the server's own lower-bound estimate (D42).
 */
export async function saveDocument(db: Database, by: Person, document: Doc, baseVersion: number, options: { source?: EditSource; pageHint?: number } = {}): Promise<SaveDocumentResult> {
  const { derived, columns } = derivedColumns(document, options.pageHint);
  if (exceedsPageLimit(derived)) return tooLong(derived.minimumPages);
  const missing = await unknownAssets(db, by.id, derived.assetIds);
  if (missing.length) return { ok: false, reason: "unknown_images", assetIds: missing };

  const result = await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(documents)
      .set({ doc: document, version: sql`${documents.version} + 1`, updatedAt: sql`now()`, updatedBy: by.id, lastEditSource: options.source ?? "manual", ...columns })
      .where(and(eq(documents.id, document.id), eq(documents.userId, by.id), eq(documents.version, baseVersion)))
      .returning({ version: documents.version });
    if (!updated) return null;
    await tx
      .delete(documentAssets)
      .where(and(eq(documentAssets.documentId, document.id), derived.assetIds.length ? notInArray(documentAssets.assetId, derived.assetIds) : undefined));
    if (derived.assetIds.length) {
      await tx
        .insert(documentAssets)
        .values(derived.assetIds.map((assetId) => ({ documentId: document.id, assetId, userId: by.id })))
        .onConflictDoNothing();
    }
    return { ok: true as const, version: updated.version };
  });
  if (result) return result;
  const current = await getDocument(db, by.id, document.id);
  return current ? { ok: false, reason: "conflict", current } : { ok: false, reason: "not_found" };
}

/** A copy named "Copy of …", sharing the original's images (assets never change). */
export async function duplicateDocument(db: Database, by: Person, documentId: string, newId: string): Promise<StoredDocument | null> {
  const original = await getDocument(db, by.id, documentId);
  if (!original) return null;
  const now = new Date().toISOString();
  const copy: Doc = { ...original.document, id: newId, title: `Copy of ${original.document.title}`.slice(0, DOCUMENT_LIMITS.title), createdAt: now, updatedAt: now };
  const created = await createDocument(db, by, copy);
  return created.ok ? { document: copy, version: created.version } : null;
}

/** Deletes the user's document; its images become unused and are removed by the retention job after 24 h. */
export async function deleteDocument(db: Database, userId: string, documentId: string): Promise<void> {
  await db.delete(documents).where(and(eq(documents.id, documentId), eq(documents.userId, userId)));
}
