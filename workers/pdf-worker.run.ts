import { test } from "vitest";
import { getDb } from "@/services/db/client";
import { runPdfWorkerLoop } from "@/services/pdf/worker";

/*
 * `npm run pdf:worker` (Phase 3, D37): the background PDF worker, for PDF_WORKER=external. It claims queued exports
 * and prints them by opening APP_INTERNAL_URL/print/… in Chromium (PDF_CHROMIUM_PATH, 131+). Run under Vitest like
 * `npm run eval:worker`, for the app's path aliases. Stops on Ctrl+C / SIGTERM after finishing what it's printing.
 */
const FOREVER_MS = 2 ** 31 - 1;

test(
  "PDF worker",
  async () => {
    const controller = new AbortController();
    for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => controller.abort());
    await runPdfWorkerLoop(getDb(), controller.signal, process.env.APP_INTERNAL_URL?.trim() || "http://localhost:3000");
  },
  FOREVER_MS,
);
