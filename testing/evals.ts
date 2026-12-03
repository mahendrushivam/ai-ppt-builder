import { SlideVisual } from "@/features/ai/types";
import type { CaseResult, EvalRunDetail, EvalRunListItem, ModelSummary } from "@/features/evals/schema";
import { createBlankSlide, createDeck } from "@/features/deck/utils/create";

/** Test data for the evaluation dashboard (Phase 2, M6). */

const score = (value: number, reason = "Fine.") => ({ score: value, reason });

/** A judge's review with every dimension at 4 (J1 at 5) and the given mean. */
export function judged(mean = 4.1): NonNullable<CaseResult["judge"]> {
  return {
    status: "judged",
    model: "gemini:gemini-3.8-flash",
    scores: { J1: score(5, "Covers every topic."), J2: score(4), J3: score(4), J4: score(4), J5: score(4), J6: score(4), J7: score(4) },
    mean,
    required: ["J1"],
    passed: true,
  };
}

export function caseResult(fields: Partial<CaseResult> & Pick<CaseResult, "caseId" | "model">): CaseResult {
  return {
    caseTitle: "A case",
    task: "outline",
    rep: 1,
    status: "passed",
    checks: [{ id: "slide-count", label: "Exactly 8 slides", passed: true, detail: "8 slides" }],
    judge: judged(),
    durationMs: 4100,
    callMs: [1900],
    usage: { inputTokens: 1200, outputTokens: 300 },
    input: { prompt: "Our Q3 roadmap for the leadership team" },
    output: { operations: 0, outline: { deckTitle: "Q3 Roadmap", slides: [{ title: "Q3 Roadmap", layout: "title", keyPoints: [], visual: SlideVisual.None }] } },
    ...fields,
  };
}

export function modelSummary(fields: Partial<ModelSummary> & Pick<ModelSummary, "model" | "label" | "providerLabel">): ModelSummary {
  return { passed: 1, failed: 0, notRun: 0, total: 1, judgeMean: 4.1, judgedBy: ["gemini:gemini-3.8-flash"], p95CallMs: 1900, inputTokens: 1200, outputTokens: 300, ...fields };
}

export const SARVAM = { model: "sarvam:sarvam-105b", label: "Sarvam 105B", providerLabel: "Sarvam" };
export const GROQ = { model: "groq:openai/gpt-oss-120b", label: "GPT-OSS 120B", providerLabel: "Groq" };

export function runListItem(fields: Partial<EvalRunListItem> = {}): EvalRunListItem {
  return {
    id: "7d9a3b8e-1111-4c1e-9a55-000000000001",
    createdAt: "2026-11-18T14:05:00.000Z",
    status: "succeeded",
    source: "cli",
    mode: "live",
    gitSha: "73dc15c0a1b2",
    triggeredBy: null,
    mine: false,
    progress: { done: 4, total: 4 },
    models: [SARVAM.model, GROQ.model],
    summary: {
      cases: ["EC-01", "EC-08"],
      repeats: 1,
      models: [modelSummary({ ...SARVAM, passed: 2, total: 2, judgeMean: 4.3 }), modelSummary({ ...GROQ, passed: 1, failed: 1, total: 2, judgeMean: 3.9 })],
    },
    error: null,
    startedAt: "2026-11-18T14:05:00.000Z",
    finishedAt: "2026-11-18T14:15:00.000Z",
    ...fields,
  };
}

const chatDeck = () => ({ ...createDeck({ title: "Q3 Product Roadmap" }), slides: [{ ...createBlankSlide("title"), title: "Q3 Product Roadmap" }] });

export function runDetail(fields: Partial<EvalRunDetail> = {}): EvalRunDetail {
  return {
    ...runListItem(),
    judgeModel: "gemini:gemini-3.8-flash",
    altJudgeModel: "groq:openai/gpt-oss-120b",
    config: { models: [SARVAM.model, GROQ.model], caseIds: ["EC-01", "EC-08"], repeats: 1 },
    results: [
      caseResult({ caseId: "EC-01", caseTitle: "Outline follows the brief", model: SARVAM.model, judge: judged(4.6) }),
      caseResult({ caseId: "EC-01", caseTitle: "Outline follows the brief", model: GROQ.model }),
      caseResult({ caseId: "EC-08", caseTitle: "A targeted edit touches only slide 3", task: "chat", model: SARVAM.model, judge: null, input: { prompt: "", message: "Make slide 3 more concise." }, output: { operations: 1, reply: "I shortened slide 3.", deck: chatDeck() } }),
      caseResult({
        caseId: "EC-08",
        caseTitle: "A targeted edit touches only slide 3",
        task: "chat",
        model: GROQ.model,
        status: "failed",
        judge: null,
        checks: [
          { id: "only-changed", label: "Only slide 3 changed", passed: false, detail: "slide 5 also changed" },
          { id: "reply-no-ids", label: "The reply has no internal ids or markdown", passed: true },
        ],
        input: { prompt: "", message: "Make slide 3 more concise." },
        output: { operations: 2, reply: "I tightened slides 3 and 5." },
      }),
    ],
    comparison: {
      runId: "7d9a3b8e-1111-4c1e-9a55-000000000000",
      createdAt: "2026-11-17T10:00:00.000Z",
      models: { [SARVAM.model]: { sharedCases: 2, passed: 1, judgeMean: 0.2 }, [GROQ.model]: { sharedCases: 2, passed: -1, judgeMean: -0.3 } },
    },
    ...fields,
  };
}
