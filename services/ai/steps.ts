import "server-only";
import { type AiStreamEvent, AiStreamEventType } from "@/features/ai/types";
import type { StepDump } from "@/services/db/documents";
import type { ToolAttempt } from "./agents/forced-tool-call";
import type { RunLog, StepKind } from "./run-log";

/*
 * Execution steps of one AI run (M5): each step is streamed to the browser as it starts and ends
 * (the Activity view) and saved with the model's structured response (see run-log.ts).
 * Agents take `steps` as an option, like `findImage`; the default records nothing.
 */

export type StepStatus = "succeeded" | "failed" | "skipped";

/** What a finished step records. `output` is the model's structured response for the step. */
export type StepResult = {
  status: StepStatus;
  label?: string;
  detail?: string;
} & Partial<Pick<StepDump, "attempts" | "output" | "operation" | "slideId" | "outlineIndex" | "round" | "toolName" | "error">>;

export type Step = { seq: number; finish: (result: StepResult) => void };

export type Steps = {
  start: (kind: StepKind, label: string, options?: { parent?: Step; detail?: string }) => Step;
};

export const noSteps: Steps = {
  start: () => ({ seq: -1, finish: () => {} }),
};

type CreateStepsOptions = {
  emit: (event: AiStreamEvent) => void;
  log: RunLog | null;
  /** The run's current model key ("provider:model"), saved with every step (Phase 2). */
  modelKey?: () => string;
};

export function createSteps({ emit, log, modelKey }: CreateStepsOptions): Steps {
  let nextSeq = 0;
  return {
    start(kind, label, options = {}) {
      const seq = nextSeq++;
      const startedAt = Date.now();
      const parentSeq = options.parent && options.parent.seq >= 0 ? options.parent.seq : undefined;
      emit({ type: AiStreamEventType.Step, step: { seq, parentSeq, kind, status: "running", label, detail: options.detail } });
      let finished = false;
      return {
        seq,
        finish(result) {
          if (finished) return;
          finished = true;
          const durationMs = Date.now() - startedAt;
          const finalLabel = result.label ?? label;
          emit({
            type: AiStreamEventType.Step,
            step: { seq, parentSeq, kind, status: result.status, label: finalLabel, detail: result.detail, durationMs, attempts: result.attempts },
          });
          // The dump's label is the final one; `status` is a column of its own.
          const { status, ...rest } = result;
          // The model is read when the step ends, so a step that moved to a fallback model records the one that answered.
          const model = modelKey ? { model: { name: modelKey() } } : {};
          log?.saveStep({ seq, kind, status, dump: { v: 1, ...rest, label: finalLabel, parentSeq, durationMs, ...model } });
        },
      };
    },
  };
}

/** zod's multi-line messages ("Invalid arguments:\n✖ Chart series …\n  → at columns[0]") → the first useful sentence. */
function readableError(message: string): string {
  const line = message
    .split("\n")
    .map((part) => part.replace(/^✖\s*/, "").trim())
    .find((part) => part !== "" && !part.startsWith("Invalid arguments") && !part.startsWith("→"));
  return (line ?? message).slice(0, 200);
}

/**
 * Collects the model attempts of a step (`requestToolInput`'s `onAttempt`): the last response is saved
 * with the step, and errors of earlier attempts explain an automatic fix.
 */
export function attemptsOf() {
  const attempts: ToolAttempt[] = [];
  return {
    onAttempt: (attempt: ToolAttempt) => attempts.push(attempt),
    summary(): Pick<StepResult, "attempts" | "output" | "detail"> {
      const last = attempts.at(-1);
      if (!last) return {};
      const errors = attempts.flatMap((attempt) => attempt.errors).slice(0, 20).map((error) => error.slice(0, 500));
      const output = { raw: last.raw.slice(0, 20_000), valid: last.valid, errors };
      const detail = last.valid && attempts.length > 1 && errors[0] ? `Fixed automatically: ${readableError(errors[0])}` : undefined;
      return { attempts: attempts.length, output, detail };
    },
    failureDetail(): string {
      const last = attempts.at(-1);
      return last ? `The AI's answer was still invalid after ${attempts.length} tries: ${readableError(last.errors[0] ?? "")}` : "The AI didn't answer.";
    },
  };
}
