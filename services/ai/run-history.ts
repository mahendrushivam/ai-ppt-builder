import "server-only";
import { and, asc, desc, eq, inArray, isNull, or } from "drizzle-orm";
import type { Database } from "@/services/db/client";
import { readAiRunRequest, readAiStepRow } from "@/services/db/documents";
import { notExpired } from "@/services/db/retention";
import { aiRuns, aiSteps } from "@/services/db/schema";

/** A run as the Activity view shows it. Raw model output stays on the server. */
export type RunSummary = {
  id: string;
  kind: "outline" | "generate" | "chat";
  status: string;
  title: string;
  createdAt: string;
  finishedAt: string | null;
  steps: {
    seq: number;
    parentSeq?: number;
    kind: string;
    status: string;
    label: string;
    detail?: string;
    durationMs?: number;
    attempts?: number;
  }[];
};

/** The latest runs for one of the user's decks (or a presentation being planned), newest first, never past their 7-day expiry. */
export async function listRuns(db: Database, userId: string, deckId: string, limit = 20): Promise<RunSummary[]> {
  const runs = await db
    .select()
    .from(aiRuns)
    // Also the outline of a presentation that was only just created and isn't linked to its runs yet.
    .where(
      and(
        eq(aiRuns.userId, userId),
        or(eq(aiRuns.deckId, deckId), and(isNull(aiRuns.deckId), eq(aiRuns.plannedDeckId, deckId))),
        notExpired(aiRuns.expiresAt),
      ),
    )
    .orderBy(desc(aiRuns.createdAt))
    .limit(limit);
  if (runs.length === 0) return [];

  const steps = await db
    .select()
    .from(aiSteps)
    .where(and(inArray(aiSteps.runId, runs.map((run) => run.id)), notExpired(aiSteps.expiresAt)))
    .orderBy(asc(aiSteps.seq));

  return runs.map((run) => ({
    id: run.id,
    kind: run.kind,
    status: run.status,
    title: runTitle(run),
    createdAt: run.createdAt.toISOString(),
    finishedAt: run.finishedAt?.toISOString() ?? null,
    steps: steps
      .filter((step) => step.runId === run.id)
      .flatMap((step) => {
        const read = readAiStepRow(step);
        if (!read.ok) return [];
        const { label, detail, durationMs, attempts, parentSeq } = read.value;
        return [{ seq: step.seq, parentSeq, kind: step.kind, status: step.status, label, detail, durationMs, attempts }];
      }),
  }));
}

function runTitle(run: { id: string; kind: "outline" | "generate" | "chat"; request: unknown }): string {
  const read = readAiRunRequest(run);
  if (!read.ok) return { outline: "Outline", generate: "Write slides", chat: "Chat" }[run.kind];
  const value = read.value;
  // The same words the browser uses for a run it starts (use-generation.ts, use-chat.ts).
  switch (value.kind) {
    case "outline":
      return `Outline: "${shorten(value.request.prompt)}"`;
    case "generate": {
      const count = value.request.outlineIndexes.length;
      return count === 1 ? "Write 1 slide" : `Write ${count} slides`;
    }
    case "chat":
      return `Chat: "${shorten(value.request.messages.at(-1)?.content ?? "")}"`;
  }
}

function shorten(text: string): string {
  return text.length > 80 ? `${text.slice(0, 79)}…` : text;
}
