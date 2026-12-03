import "server-only";
import { z } from "zod";
import type { Deck } from "@/features/deck/types";
import { deckOperationSchema, deckSchema } from "@/features/deck/utils/schema";
import { chatRequestSchema, generateRequestSchema, outlineRequestSchema } from "@/features/ai/utils/stream-protocol";
import type { AI_RUN_KINDS, AiRunRow, AiStepRow, DeckRow } from "./schema";

/*
 * JSON stored in the database is untrusted (decision D4), the same rule the app already applies
 * to localStorage: every document is validated with zod before use. A row that fails validation
 * is reported, never thrown, so one bad row can't break a listing.
 */

export type ReadResult<T> = { ok: true; value: T } | { ok: false; problem: string };

/** Shape version of `decks.doc` that `deckSchema` describes. */
export const CURRENT_DECK_DOC_VERSION = 2;

export function readDeckRow(row: Pick<DeckRow, "id" | "doc" | "docVersion">): ReadResult<Deck> {
  if (row.docVersion !== CURRENT_DECK_DOC_VERSION) {
    return { ok: false, problem: `Deck ${row.id} has unsupported doc_version ${row.docVersion}.` };
  }
  const parsed = deckSchema.safeParse(row.doc);
  if (!parsed.success) return { ok: false, problem: `Deck ${row.id} is invalid: ${z.prettifyError(parsed.error)}` };
  if (parsed.data.id !== row.id) return { ok: false, problem: `Deck ${row.id} contains a document for ${parsed.data.id}.` };
  return { ok: true, value: parsed.data };
}

type AiRunKind = (typeof AI_RUN_KINDS)[number];

/**
 * What an `ai_runs.request` may contain for each kind: the route's validated request body.
 * Chat runs leave out the deck snapshot, which is saved with the deck itself.
 */
export const aiRunRequestSchemas = {
  outline: outlineRequestSchema,
  generate: generateRequestSchema,
  chat: chatRequestSchema.omit({ deck: true }),
} satisfies Record<AiRunKind, z.ZodType>;

export type AiRunRequest = {
  [K in AiRunKind]: { kind: K; request: z.output<(typeof aiRunRequestSchemas)[K]> };
}[AiRunKind];

export function readAiRunRequest(row: Pick<AiRunRow, "id" | "kind" | "request">): ReadResult<AiRunRequest> {
  const parsed = aiRunRequestSchemas[row.kind].safeParse(row.request);
  if (!parsed.success) return { ok: false, problem: `AI run ${row.id} has an invalid request: ${z.prettifyError(parsed.error)}` };
  return { ok: true, value: { kind: row.kind, request: parsed.data } as AiRunRequest };
}

/**
 * One execution step, stored whole as JSON (decision D4). Version 1. Fields are optional because
 * steps differ by kind; unknown fields are dropped on read. Text fields are bounded so a stored
 * dump can't carry unbounded model output into the UI.
 */
export const stepDumpSchema = z.object({
  v: z.literal(1),
  /** Shown in the Activity timeline, e.g. "Slide 3 · Q3 priorities by team". */
  label: z.string().min(1).max(200),
  /** A short note shown under the label, e.g. "Fixed automatically: chart values didn't match". */
  detail: z.string().max(300).optional(),
  /** `seq` of the step this one belongs to (a tool call's round, an image's slide). */
  parentSeq: z.int().min(0).optional(),
  outlineIndex: z.int().min(0).max(11).optional(),
  round: z.int().min(1).max(4).optional(),
  toolName: z.string().max(64).optional(),
  attempts: z.int().min(0).max(10).optional(),
  durationMs: z.int().min(0).optional(),
  slideId: z.string().max(64).optional(),
  model: z
    .object({
      /** Phase 2: the model key, "provider:model". */
      name: z.string().max(120),
      reasoning: z.enum(["off", "low"]),
      finishReason: z.enum(["stop", "tool_calls", "length"]).nullable(),
      latencyMs: z.int().min(0),
    })
    .partial()
    .optional(),
  /** The model's structured response for this step and whether it passed validation. */
  output: z
    .object({
      raw: z.string().max(20_000),
      valid: z.boolean(),
      errors: z.array(z.string().max(500)).max(20),
    })
    .optional(),
  operation: deckOperationSchema.optional(),
  error: z.object({ code: z.string().max(64), message: z.string().max(500) }).optional(),
});

export type StepDump = z.infer<typeof stepDumpSchema>;

export function readAiStepRow(row: Pick<AiStepRow, "id" | "dump">): ReadResult<StepDump> {
  const parsed = stepDumpSchema.safeParse(row.dump);
  if (!parsed.success) return { ok: false, problem: `AI step ${row.id} has an invalid dump: ${z.prettifyError(parsed.error)}` };
  return { ok: true, value: parsed.data };
}

/** Reads many rows, keeping the valid ones and logging the rest, so one bad row doesn't hide the others. */
export function keepValid<R, T>(rows: R[], read: (row: R) => ReadResult<T>): T[] {
  return rows.flatMap((row) => {
    const result = read(row);
    if (result.ok) return [result.value];
    console.error("Skipped an invalid database row:", result.problem);
    return [];
  });
}
