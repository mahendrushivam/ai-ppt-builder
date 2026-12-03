import "server-only";
import { and, count, eq, gt, inArray, lt, sql } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "./client";
import { documents, pdfExportFiles, pdfExports } from "./schema";

/*
 * The PDF export queue (P3-M6, D37): the web server queues, the background worker claims with FOR UPDATE SKIP LOCKED
 * (safe with several workers), renders, and stores the file for an hour. Limits: 10 exports per user per 10 minutes,
 * one active export per document (a second Export joins it).
 */
export const RATE_LIMIT = { count: 10, windowMinutes: 10 } as const;
export const STALE_AFTER_SECONDS = 60;

export const exportOptionsSchema = z.object({ bookmarks: z.boolean().default(true) });
export type ExportOptions = z.infer<typeof exportOptionsSchema>;

export type ExportView = {
  id: string;
  documentId: string | null;
  status: (typeof pdfExports.$inferSelect)["status"];
  documentVersion: number | null;
  pageCount: number | null;
  byteSize: number | null;
  error: string | null;
  createdAt: string;
  finishedAt: string | null;
  downloadable: boolean;
};

export type EnqueueResult = { ok: true; export: ExportView; joined: boolean } | { ok: false; reason: "not_found" | "rate_limited" };

const isUniqueViolation = (error: unknown) => {
  const cause = error instanceof Error && error.cause ? error.cause : error;
  return (cause as { code?: string })?.code === "23505";
};

export async function enqueueExport(db: Database, userId: string, documentId: string, options: ExportOptions): Promise<EnqueueResult> {
  const [document] = await db.select({ id: documents.id }).from(documents).where(and(eq(documents.id, documentId), eq(documents.userId, userId))).limit(1);
  if (!document) return { ok: false, reason: "not_found" };
  const active = await activeExport(db, userId, documentId);
  if (active) return { ok: true, export: active, joined: true };
  const [{ recent }] = await db
    .select({ recent: count() })
    .from(pdfExports)
    .where(and(eq(pdfExports.userId, userId), gt(pdfExports.createdAt, sql`now() - make_interval(mins => ${RATE_LIMIT.windowMinutes})`)));
  if (recent >= RATE_LIMIT.count) return { ok: false, reason: "rate_limited" };
  try {
    const [row] = await db.insert(pdfExports).values({ userId, documentId, options }).returning({ id: pdfExports.id });
    return { ok: true, export: (await getExport(db, userId, row.id))!, joined: false };
  } catch (error) {
    // Another tab queued it at the same moment.
    if (!isUniqueViolation(error)) throw error;
    const raced = await activeExport(db, userId, documentId);
    if (!raced) throw error;
    return { ok: true, export: raced, joined: true };
  }
}

async function activeExport(db: Database, userId: string, documentId: string): Promise<ExportView | null> {
  const [row] = await db
    .select({ id: pdfExports.id })
    .from(pdfExports)
    .where(and(eq(pdfExports.userId, userId), eq(pdfExports.documentId, documentId), inArray(pdfExports.status, ["queued", "running"])))
    .limit(1);
  return row ? getExport(db, userId, row.id) : null;
}

export async function getExport(db: Database, userId: string, exportId: string): Promise<ExportView | null> {
  if (!z.uuid().safeParse(exportId).success) return null;
  const [row] = await db
    .select({ export: pdfExports, downloadable: sql<boolean>`${pdfExportFiles.exportId} is not null` })
    .from(pdfExports)
    .leftJoin(pdfExportFiles, and(eq(pdfExportFiles.exportId, pdfExports.id), gt(pdfExportFiles.expiresAt, sql`now()`)))
    .where(and(eq(pdfExports.id, exportId), eq(pdfExports.userId, userId)))
    .limit(1);
  if (!row) return null;
  const item = row.export;
  return {
    id: item.id,
    documentId: item.documentId,
    status: item.status,
    documentVersion: item.documentVersion,
    pageCount: item.pageCount,
    byteSize: item.byteSize,
    error: item.error,
    createdAt: item.createdAt.toISOString(),
    finishedAt: item.finishedAt?.toISOString() ?? null,
    downloadable: Boolean(row.downloadable),
  };
}

/** The file and its document's title, for the owner only, while it's kept. */
export async function getExportFile(db: Database, userId: string, exportId: string): Promise<{ bytes: Buffer; title: string } | null> {
  if (!z.uuid().safeParse(exportId).success) return null;
  const [row] = await db
    .select({ bytes: pdfExportFiles.bytes, title: documents.title })
    .from(pdfExportFiles)
    .innerJoin(pdfExports, eq(pdfExports.id, pdfExportFiles.exportId))
    .leftJoin(documents, eq(documents.id, pdfExports.documentId))
    .where(and(eq(pdfExportFiles.exportId, exportId), eq(pdfExports.userId, userId), gt(pdfExportFiles.expiresAt, sql`now()`)))
    .limit(1);
  return row ? { bytes: row.bytes, title: row.title ?? "document" } : null;
}

export type ClaimedExport = { id: string; userId: string; documentId: string; documentVersion: number; pageEstimate: number; options: ExportOptions };

/** Worker: the oldest queued export, marked running with the version it will render. */
export async function claimNextExport(db: Database): Promise<ClaimedExport | null> {
  const result = await db.execute<{ id: string; user_id: string; document_id: string | null; document_version: number | null; page_estimate: number | null; options: unknown }>(sql`
    update pdf_exports e set status = 'running', started_at = now(), heartbeat_at = now(),
      document_version = (select version from documents d where d.id = e.document_id)
    where e.id = (select id from pdf_exports where status = 'queued' order by created_at for update skip locked limit 1)
    returning e.id, e.user_id, e.document_id, e.document_version,
      (select page_estimate from documents d where d.id = e.document_id) as page_estimate, e.options`);
  const [row] = result.rows;
  if (!row) return null;
  if (!row.document_id || row.document_version === null) {
    await failExport(db, row.id, "The document was deleted before its PDF was made.");
    return null;
  }
  const options = exportOptionsSchema.safeParse(row.options);
  return { id: row.id, userId: row.user_id, documentId: row.document_id, documentVersion: row.document_version, pageEstimate: row.page_estimate ?? 1, options: options.success ? options.data : { bookmarks: true } };
}

export async function touchExport(db: Database, exportId: string): Promise<void> {
  await db.update(pdfExports).set({ heartbeatAt: sql`now()` }).where(and(eq(pdfExports.id, exportId), eq(pdfExports.status, "running")));
}

export async function finishExport(db: Database, exportId: string, result: { bytes: Buffer; pageCount: number; durationMs: number }): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.insert(pdfExportFiles).values({ exportId, bytes: result.bytes });
    await tx
      .update(pdfExports)
      .set({ status: "succeeded", pageCount: result.pageCount, byteSize: result.bytes.length, durationMs: result.durationMs, finishedAt: sql`now()` })
      .where(and(eq(pdfExports.id, exportId), eq(pdfExports.status, "running")));
  });
}

export async function failExport(db: Database, exportId: string, message: string): Promise<void> {
  await db
    .update(pdfExports)
    .set({ status: "failed", error: message.slice(0, 500), finishedAt: sql`now()` })
    .where(and(eq(pdfExports.id, exportId), inArray(pdfExports.status, ["queued", "running"])));
}

/** Running exports whose worker stopped (no heartbeat for a minute) fail with a reason. */
export async function failStaleExports(db: Database): Promise<number> {
  const stale = await db
    .update(pdfExports)
    .set({ status: "failed", error: "The PDF worker stopped while making this PDF. Try again.", finishedAt: sql`now()` })
    .where(and(eq(pdfExports.status, "running"), lt(pdfExports.heartbeatAt, sql`now() - make_interval(secs => ${STALE_AFTER_SECONDS})`)))
    .returning({ id: pdfExports.id });
  return stale.length;
}

/** Retention: files after an hour, log rows after their expiry. */
export async function deleteExpiredExports(db: Database): Promise<{ files: number; exports: number }> {
  const files = await db.delete(pdfExportFiles).where(lt(pdfExportFiles.expiresAt, sql`now()`)).returning({ id: pdfExportFiles.exportId });
  const exports = await db.delete(pdfExports).where(lt(pdfExports.expiresAt, sql`now()`)).returning({ id: pdfExports.id });
  return { files: files.length, exports: exports.length };
}
