import { AiErrorCode, type AiStreamEvent, AiStreamEventType, type Outline, SlideGenerationStatus } from "@/features/ai/types";
import type { Deck, DeckBrief, DeckOperation } from "@/features/deck/types";
import { createDeck } from "@/features/deck/utils/create";
import { applyOperation } from "@/features/deck/utils/operations";
import { type CaseResult, type CheckResult, JUDGE_PASS_SCORE, type JudgeResult, type ModelSummary, type RunSummary } from "@/features/evals/schema";
import { runChatTurn } from "@/services/ai/agents/chat-agent";
import { createOutline } from "@/services/ai/agents/outline-agent";
import { generateSlides } from "@/services/ai/agents/slide-generator";
import { type ModelSession, modelSession } from "@/services/ai/providers/client";
import type { ModelRef } from "@/services/ai/providers/config";
import { modelLabel } from "@/services/ai/providers/models";
import { PROFILES } from "@/services/ai/providers/profiles";
import { createSteps, type Steps } from "@/services/ai/steps";
import type { FindImage } from "@/services/images/openverse";
import { ImageSearchStatus } from "@/services/images/types";
import { type EvalConfig, judgeFor } from "./config";
import { judgeOutput, meanScore } from "./judge";
import type { EvalCase, EvalInput, EvalOutput } from "./types";

/*
 * Runs the evaluation cases through the real agents (outline, slide writer, chat) on each model under test, then
 * scores every output with the case's deterministic checks and the AI judge (docs/phase-2/06 §5).
 */

/** Steps that are one model call each; their durations give "time per call". */
const CALL_STEPS = new Set(["outline_draft", "slide_generate", "chat_round"]);

/** Image searches would call Openverse and make runs slower and less repeatable; image blocks keep their query and alt text. */
const noImages: FindImage = async () => ({ status: ImageSearchStatus.NotFound });

type Failure = { code: string; message: string };

function applyAll(deck: Deck, operations: DeckOperation[]): Deck {
  return operations.reduce((current, operation) => {
    const result = applyOperation(current, operation);
    return result.ok ? result.deck : current;
  }, deck);
}

type Produced = { output: EvalOutput; failure: Failure | null };

async function writeSlides(prompt: string, outline: Outline, brief: DeckBrief, model: ModelSession, steps: Steps, emit: (event: AiStreamEvent) => void, signal: AbortSignal) {
  const events: AiStreamEvent[] = [];
  await generateSlides({
    prompt,
    outline,
    outlineIndexes: outline.slides.map((_, index) => index),
    afterSlideId: null,
    brief,
    signal,
    emit: (event) => {
      events.push(event);
      emit(event);
    },
    findImage: noImages,
    steps,
    model,
  });
  const operations = events.flatMap((event) => (event.type === AiStreamEventType.Operation ? [event.operation] : []));
  const error = events.find((event) => event.type === AiStreamEventType.Error);
  return {
    deck: applyAll(createDeck({ title: outline.deckTitle, brief }), operations),
    operations,
    failedSlides: events.filter((event) => event.type === AiStreamEventType.SlideProgress && event.status === SlideGenerationStatus.Failed).length,
    failure: error && error.type === AiStreamEventType.Error ? { code: error.code, message: error.message } : null,
  };
}

async function produce(input: EvalInput, model: ModelSession, steps: Steps, events: AiStreamEvent[], toolCalls: string[], signal: AbortSignal): Promise<Produced> {
  const emit = (event: AiStreamEvent) => events.push(event);
  const base: EvalOutput = { operations: [], toolCalls, events, failedSlides: 0, rounds: 0, slideFailures: [] };

  if (input.kind === "chat") {
    await runChatTurn({ deck: input.deck, messages: [{ role: "user", content: input.message }], selectedSlideId: input.selectedSlideId, signal, emit, steps, model, findImage: noImages });
    const operations = events.flatMap((event) => (event.type === AiStreamEventType.Operation ? [event.operation] : []));
    const message = events.findLast((event) => event.type === AiStreamEventType.Message);
    const reply = message?.type === AiStreamEventType.Message ? message.text : events.flatMap((event) => (event.type === AiStreamEventType.MessageDelta ? [event.text] : [])).join("");
    const error = events.find((event) => event.type === AiStreamEventType.Error);
    return {
      output: { ...base, before: input.deck, deck: applyAll(input.deck, operations), operations, reply },
      failure: error?.type === AiStreamEventType.Error ? { code: error.code, message: error.message } : null,
    };
  }

  let outline: Outline;
  if (input.kind === "slides") {
    outline = input.outline;
  } else {
    const drafted = await createOutline({ prompt: input.prompt, slideCount: input.slideCount, brief: input.brief, signal, steps, model });
    if (!drafted.ok) return { output: base, failure: { code: drafted.failure.code, message: drafted.failure.message } };
    outline = drafted.outline;
    if (input.kind === "outline") return { output: { ...base, outline }, failure: null };
  }
  const written = await writeSlides(input.prompt, outline, input.brief, model, steps, emit, signal);
  return {
    output: { ...base, outline: input.kind === "slides" ? undefined : outline, deck: written.deck, operations: written.operations, failedSlides: written.failedSlides },
    failure: written.failure,
  };
}

/** Runs one case once on one model. Never throws: every problem ends up in the result. */
export async function runCase(evalCase: EvalCase, model: ModelRef, rep: number, config: EvalConfig, signal: AbortSignal = new AbortController().signal): Promise<CaseResult> {
  const started = Date.now();
  const usage = { inputTokens: 0, outputTokens: 0 };
  const callMs: number[] = [];
  const events: AiStreamEvent[] = [];
  const toolCalls: string[] = [];
  let rounds = 0;
  const slideFailures: string[] = [];
  const session = modelSession(model, undefined, {
    config: config.ai,
    allowFallback: false,
    onUsage: (call) => {
      usage.inputTokens += call.inputTokens;
      usage.outputTokens += call.outputTokens;
    },
  });
  // Steps give each model call's duration, and the names of the tools the chat called.
  const recorded = createSteps({
    emit: (event) => {
      if (event.type === AiStreamEventType.Step && event.step.status !== "running" && event.step.durationMs !== undefined && CALL_STEPS.has(event.step.kind)) callMs.push(event.step.durationMs);
    },
    log: null,
  });
  const steps: Steps = {
    start(kind, label, options) {
      if (kind === "chat_round") rounds += 1;
      const step = recorded.start(kind, label, options);
      return {
        seq: step.seq,
        finish(result) {
          if (result.toolName) toolCalls.push(result.toolName);
          // Why a slide couldn't be written (invalid after a correction, cut off…), for the dashboard.
          if (kind === "slide_generate" && result.status === "failed") {
            slideFailures.push(`slide ${(result.outlineIndex ?? 0) + 1}: ${result.detail ?? "failed"}`);
          }
          step.finish(result);
        },
      };
    },
  };

  const input = evalCase.input;
  const summaryOf = (output: EvalOutput) => ({
    ...(output.outline ? { outline: output.outline } : {}),
    ...(output.deck ? { deck: output.deck } : {}),
    ...(output.reply !== undefined ? { reply: output.reply.slice(0, 4000) } : {}),
    operations: output.operations.length,
  });
  const base = {
    caseId: evalCase.id,
    caseTitle: evalCase.title,
    task: evalCase.task,
    model: model.key,
    rep,
    input: { prompt: input.kind === "chat" ? "" : input.prompt, ...(input.kind === "chat" ? { message: input.message } : {}) },
  };

  let produced: Produced;
  try {
    produced = await produce(input, session, steps, events, toolCalls, signal);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ...base, status: "error", checks: [], judge: null, durationMs: Date.now() - started, callMs, usage, output: { operations: 0 }, error: message.slice(0, 500) };
  }
  const output: EvalOutput = { ...produced.output, rounds, slideFailures };
  const failure = produced.failure;
  if (failure) {
    return {
      ...base,
      // An exhausted quota says nothing about quality: "not run", never "failed" (review 3).
      status: failure.code === AiErrorCode.RateLimited ? "not_run" : "error",
      checks: [],
      judge: null,
      durationMs: Date.now() - started,
      callMs,
      usage,
      output: summaryOf(output),
      error: failure.message.slice(0, 500),
    };
  }

  const checks: CheckResult[] = evalCase.checks.map((check) => {
    try {
      const outcome = check.run({ input, output });
      return { id: check.id, label: check.label, passed: outcome.passed, ...(outcome.detail ? { detail: outcome.detail.slice(0, 500) } : {}) };
    } catch (error) {
      return { id: check.id, label: check.label, passed: false, detail: `The check couldn't run: ${error instanceof Error ? error.message : String(error)}`.slice(0, 500) };
    }
  });

  const judge = await judgeCase(evalCase, output, model, config, signal);
  const required = evalCase.judge?.dimensions ?? [];
  const checksPassed = checks.every((check) => check.passed);
  const judgePart = required.length === 0 ? "passed" : judge?.status === "judged" ? (judge.passed ? "passed" : "failed") : "unknown";
  return {
    ...base,
    // Without an independent judge, a case that needs one can't be decided: "not run" rather than failed.
    status: !checksPassed || judgePart === "failed" ? "failed" : judgePart === "unknown" ? "not_run" : "passed",
    checks,
    judge,
    durationMs: Date.now() - started,
    callMs,
    usage,
    output: summaryOf(output),
    ...(judgePart === "unknown" && checksPassed ? { error: "The judge couldn't score this output, so the case isn't decided." } : {}),
  };
}

async function judgeCase(evalCase: EvalCase, output: EvalOutput, model: ModelRef, config: EvalConfig, signal: AbortSignal): Promise<JudgeResult | null> {
  const hasSlides = (output.deck?.slides.length ?? 0) > 0 || (output.outline?.slides.length ?? 0) > 0;
  if (!hasSlides) return null;
  const judge = judgeFor(config, model);
  if (!judge) {
    const wanted = model.provider === config.judge.provider ? config.altJudge : config.judge;
    return { status: "not_judged", model: null, reason: `${config.ai.providers[wanted.provider].envKey} isn't set, so ${wanted.key} can't judge ${PROFILES[model.provider].label} outputs.` };
  }
  try {
    const outcome = await judgeOutput({ evalCase, output, judge, ai: config.ai, signal });
    if (!outcome.ok) return { status: "not_judged", model: judge.key, reason: `The judge's answer stayed invalid: ${outcome.problem}`.slice(0, 300) };
    const required = evalCase.judge?.dimensions ?? [];
    return {
      status: "judged",
      model: judge.key,
      scores: outcome.review,
      mean: Math.round(meanScore(outcome.review) * 100) / 100,
      required,
      passed: required.every((dimension) => outcome.review[dimension].score >= JUDGE_PASS_SCORE),
    };
  } catch (error) {
    return { status: "not_judged", model: judge.key, reason: `The judge failed: ${error instanceof Error ? error.message : String(error)}`.slice(0, 300) };
  }
}

function percentile95(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(sorted.length * 0.95) - 1)];
}

export function summarizeRun(results: CaseResult[], config: Pick<EvalConfig, "models" | "repeats">, caseIds: string[]): RunSummary {
  const models: ModelSummary[] = config.models.map((model) => {
    const own = results.filter((result) => result.model === model.key);
    const judged = own.flatMap((result) => (result.judge?.status === "judged" ? [result.judge] : []));
    return {
      model: model.key,
      label: modelLabel(model.modelId),
      providerLabel: PROFILES[model.provider].label,
      passed: own.filter((result) => result.status === "passed").length,
      failed: own.filter((result) => result.status === "failed" || result.status === "error").length,
      notRun: own.filter((result) => result.status === "not_run").length,
      total: own.length,
      judgeMean: judged.length > 0 ? Math.round((judged.reduce((sum, judge) => sum + judge.mean, 0) / judged.length) * 100) / 100 : null,
      judgedBy: [...new Set(judged.map((judge) => judge.model))],
      p95CallMs: percentile95(own.flatMap((result) => result.callMs)),
      inputTokens: own.reduce((sum, result) => sum + result.usage.inputTokens, 0),
      outputTokens: own.reduce((sum, result) => sum + result.usage.outputTokens, 0),
    };
  });
  return { cases: caseIds, repeats: config.repeats, models };
}

/**
 * Runs every case on every model. Models of one provider run one after another (so a provider's rate limits are
 * respected); providers run in parallel. `onResult` is awaited as each result is ready. Once `signal` is aborted, no
 * new case starts and the case in progress is stopped; results after that are dropped.
 */
export async function runEvaluation(
  config: EvalConfig,
  cases: EvalCase[],
  onResult?: (result: CaseResult) => void | Promise<void>,
  signal: AbortSignal = new AbortController().signal,
): Promise<{ results: CaseResult[]; summary: RunSummary }> {
  const byProvider = new Map<string, ModelRef[]>();
  for (const model of config.models) byProvider.set(model.provider, [...(byProvider.get(model.provider) ?? []), model]);

  const lanes = [...byProvider.values()].map(async (models) => {
    const results: CaseResult[] = [];
    for (const model of models) {
      for (let rep = 1; rep <= config.repeats; rep++) {
        for (const evalCase of cases) {
          if (signal.aborted) return results;
          const result = await runCase(evalCase, model, rep, config, signal);
          if (signal.aborted) return results;
          results.push(result);
          await onResult?.(result);
        }
      }
    }
    return results;
  });
  const order = (result: CaseResult) => [result.caseId, config.models.findIndex((model) => model.key === result.model), result.rep];
  const results = (await Promise.all(lanes)).flat().sort((a, b) => {
    const [ca, ma, ra] = order(a);
    const [cb, mb, rb] = order(b);
    return String(ca).localeCompare(String(cb)) || Number(ma) - Number(mb) || Number(ra) - Number(rb);
  });
  return { results, summary: summarizeRun(results, config, cases.map((evalCase) => evalCase.id)) };
}
