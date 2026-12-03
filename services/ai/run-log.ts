import "server-only";
import { and, eq } from "drizzle-orm";
import type { Database } from "@/services/db/client";
import type { StepDump } from "@/services/db/documents";
import { deleteExpiredRowsAtMostHourly } from "@/services/db/retention";
import { AI_RUN_STATUSES, type AI_RUN_KINDS, type AI_STEP_KINDS, type AI_STEP_STATUSES, aiRuns, aiSteps, decks, MAX_STEP_DUMP_BYTES } from "@/services/db/schema";

/*
 * Stores one AI request (a run) and its execution steps in PostgreSQL, for the Activity view and for
 * debugging what the model returned at each step (M5). Each step is one JSON dump; everything
 * expires after 7 days (enforced by the database).
 *
 * Logging is best-effort (decision D7): a database problem is logged and never fails the AI request.
 */

export type RunKind = (typeof AI_RUN_KINDS)[number];
export type RunStatus = (typeof AI_RUN_STATUSES)[number];
export type StepKind = (typeof AI_STEP_KINDS)[number];
export type StoredStepStatus = (typeof AI_STEP_STATUSES)[number];

export type RunLog = {
  runId: string;
  saveStep: (step: { seq: number; kind: StepKind; status: StoredStepStatus; dump: StepDump }) => void;
  /** Waits for the saved steps, then records how the run ended. */
  finish: (status: Exclude<RunStatus, "running">) => Promise<void>;
};

type StartRunOptions = {
  runId: string;
  userId: string;
  /** Only linked when it is one of the user's saved decks (a deck that isn't saved yet is left out). */
  deckId: string | null;
  kind: RunKind;
  /** The validated request body, without any deck snapshot. */
  request: unknown;
};

export async function startRunLog(db: Database, options: StartRunOptions): Promise<RunLog> {
  const pending: Promise<unknown>[] = [];
  let started = false;
  let deckId: string | null = null;
  try {
    void deleteExpiredRowsAtMostHourly(db);
    deckId = options.deckId ? await ownedDeckId(db, options.userId, options.deckId) : null;
    await db
      .insert(aiRuns)
      .values({ id: options.runId, userId: options.userId, deckId, plannedDeckId: options.deckId, kind: options.kind, request: options.request })
      .onConflictDoNothing({ target: aiRuns.id });
    started = true;
  } catch (error) {
    console.error("Starting the AI run log failed:", error);
  }

  return {
    runId: options.runId,
    saveStep: ({ seq, kind, status, dump }) => {
      if (!started) return;
      pending.push(
        db
          .insert(aiSteps)
          .values({ runId: options.runId, seq, kind, status, dump: fitDump(dump) })
          .catch((error: unknown) => console.error("Saving an AI step failed:", error)),
      );
    },
    finish: async (status) => {
      if (!started) return;
      await Promise.allSettled(pending);
      // A presentation created on Home is saved while its outline is drafted: link it once it exists.
      if (deckId === null && options.deckId) {
        deckId = await ownedDeckId(db, options.userId, options.deckId).catch(() => null);
      }
      await db
        .update(aiRuns)
        .set({ status, finishedAt: new Date(), ...(deckId ? { deckId } : {}) })
        .where(eq(aiRuns.id, options.runId))
        .catch((error: unknown) => console.error("Finishing the AI run log failed:", error));
    },
  };
}

async function ownedDeckId(db: Database, userId: string, deckId: string): Promise<string | null> {
  const [row] = await db.select({ id: decks.id }).from(decks).where(and(eq(decks.id, deckId), eq(decks.userId, userId))).limit(1);
  return row?.id ?? null;
}

/** Keeps a dump under the size the database accepts: the operation goes first, then the raw output is shortened. */
function fitDump(dump: StepDump): StepDump {
  if (JSON.stringify(dump).length <= MAX_STEP_DUMP_BYTES - 1024) return dump;
  const withoutOperation: StepDump = { ...dump, operation: undefined };
  if (JSON.stringify(withoutOperation).length <= MAX_STEP_DUMP_BYTES - 1024) return withoutOperation;
  return { ...withoutOperation, output: withoutOperation.output && { ...withoutOperation.output, raw: withoutOperation.output.raw.slice(0, 8000) } };
}

const RUN_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const DECK_ID_PATTERN = /^deck_[a-z0-9]{12}$/;

/**
 * The run id the browser chose (`x-run-id`, so it can match the run to its request) and the deck the
 * request is for (`x-deck-id`). Headers keep the stored request body exactly the validated route body.
 */
export function runIdentity(request: Request): { runId: string; deckId: string | null } {
  const runId = request.headers.get("x-run-id") ?? "";
  const deckId = request.headers.get("x-deck-id") ?? "";
  return {
    runId: RUN_ID_PATTERN.test(runId) ? runId.toLowerCase() : crypto.randomUUID(),
    deckId: DECK_ID_PATTERN.test(deckId) ? deckId : null,
  };
}

/** Opens the run log, or returns null when the database can't be used (logging is best-effort). */
export async function openRunLog(getDatabase: () => Database, options: StartRunOptions): Promise<RunLog | null> {
  try {
    return await startRunLog(getDatabase(), options);
  } catch (error) {
    console.error("The AI run can't be logged:", error);
    return null;
  }
}

/** Works out how a streamed run ended from the events it sent. */
export function runOutcome() {
  let failed = false;
  let slidesDone = 0;
  let slidesFailed = 0;
  return {
    observe(event: { type: string; status?: string }) {
      if (event.type === "error") failed = true;
      if (event.type === "slide_progress" && event.status === "done") slidesDone += 1;
      if (event.type === "slide_progress" && event.status === "failed") slidesFailed += 1;
    },
    status(aborted: boolean): Exclude<RunStatus, "running"> {
      if (aborted) return "cancelled";
      if (failed) return slidesDone > 0 ? "partial" : "failed";
      return slidesFailed > 0 ? "partial" : "succeeded";
    },
  };
}
