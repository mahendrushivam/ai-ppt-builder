import "server-only";
import { type Database, getDb } from "@/services/db/client";
import { claimNextExport, type ClaimedExport, failExport, failStaleExports, finishExport, touchExport } from "@/services/db/pdf-exports-store";
import { closePdfBrowser, renderPdf } from "./render";
import { createPrintToken } from "./token";

/*
 * The PDF worker (D37, review 1: a background worker). PDF_WORKER=external (production): `npm run pdf:worker` runs
 * it as its own process, reaching the app at APP_INTERNAL_URL over its own network route (review 2).
 * PDF_WORKER=inline (the development default): the web server runs exports itself after queueing one.
 * At most 2 exports render at once per worker; each has a heartbeat, and a timeout that grows with its pages (D41).
 */
export const MAX_CONCURRENT_EXPORTS = 2;
const HEARTBEAT_MS = 10_000;

export function pdfWorkerMode(env: Record<string, string | undefined> = process.env): "inline" | "external" {
  return env.PDF_WORKER?.trim().toLowerCase() === "external" ? "external" : "inline";
}

/** D41: 30 s plus 0.15 s per page, at most 90 s (M0: ≈ 100 ms per page). */
export function renderTimeoutMs(pageEstimate: number): number {
  return Math.min(90_000, 30_000 + 150 * Math.max(1, pageEstimate));
}

type WorkerState = { running: number; draining: boolean; again: boolean };
const globalForWorker = globalThis as typeof globalThis & { __pdfWorker?: WorkerState };
const state = () => (globalForWorker.__pdfWorker ??= { running: 0, draining: false, again: false });

async function runExport(db: Database, job: ClaimedExport, appUrl: string): Promise<void> {
  const started = Date.now();
  const heartbeat = setInterval(() => void touchExport(db, job.id).catch(() => undefined), HEARTBEAT_MS);
  try {
    const token = createPrintToken({ userId: job.userId, documentId: job.documentId });
    const url = `${appUrl.replace(/\/$/, "")}/print/documents/${job.documentId}?token=${encodeURIComponent(token)}`;
    const timeoutMs = renderTimeoutMs(job.pageEstimate);
    const rendered = await withTimeout(renderPdf(url, { timeoutMs, bookmarks: job.options.bookmarks }), timeoutMs + 5000);
    if (rendered.blocked.length) console.warn(`PDF ${job.id}: blocked ${rendered.blocked.length} request(s) outside the app.`);
    await finishExport(db, job.id, { bytes: rendered.pdf, pageCount: Math.max(1, rendered.pages), durationMs: Date.now() - started });
  } catch (error) {
    console.error(`PDF export ${job.id} failed:`, error);
    const timedOut = error instanceof Error && /timeout|timed out/i.test(error.message);
    await failExport(db, job.id, timedOut ? "Making the PDF took too long. Try again, or use Print." : "The PDF couldn't be made. Try again, or use Print.").catch(() => undefined);
  } finally {
    clearInterval(heartbeat);
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([promise, new Promise<T>((_, reject) => setTimeout(() => reject(new Error(`Timed out after ${ms} ms`)), ms))]);
}

/** Claims and starts queued exports while there is room. Returns how many started. */
export async function drainPdfQueue(db: Database, appUrl: string): Promise<number> {
  const current = state();
  if (current.draining) {
    current.again = true;
    return 0;
  }
  current.draining = true;
  let started = 0;
  try {
    do {
      current.again = false;
      await failStaleExports(db);
      while (current.running < MAX_CONCURRENT_EXPORTS) {
        const job = await claimNextExport(db);
        if (!job) break;
        current.running += 1;
        started += 1;
        void runExport(db, job, appUrl).finally(() => {
          current.running -= 1;
          void drainPdfQueue(db, appUrl).catch(() => undefined);
        });
      }
    } while (current.again);
  } finally {
    current.draining = false;
  }
  return started;
}

/** Inline mode: after queueing, the web server starts the export itself. Never throws. */
export function kickPdfWorker(appUrl: string): void {
  if (pdfWorkerMode() !== "inline") return;
  try {
    void drainPdfQueue(getDb(), process.env.APP_INTERNAL_URL?.trim() || appUrl).catch((error: unknown) => console.error("The PDF queue couldn't be processed:", error));
  } catch (error) {
    console.error("The PDF queue couldn't be processed:", error);
  }
}

/** External mode: `npm run pdf:worker`. Checks the queue every second until stopped. */
export async function runPdfWorkerLoop(db: Database, signal: AbortSignal, appUrl: string, pollMs = 1000, log: (line: string) => void = console.log): Promise<void> {
  log(`PDF worker started: up to ${MAX_CONCURRENT_EXPORTS} at once, printing from ${appUrl}.`);
  while (!signal.aborted) {
    await drainPdfQueue(db, appUrl).catch((error: unknown) => console.error("The PDF queue couldn't be processed:", error));
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, pollMs);
      signal.addEventListener("abort", () => (clearTimeout(timer), resolve()), { once: true });
    });
  }
  while (state().running > 0) await new Promise((resolve) => setTimeout(resolve, 200));
  await closePdfBrowser();
  log("PDF worker stopped.");
}
