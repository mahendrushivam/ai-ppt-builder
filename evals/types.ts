import type { AiStreamEvent, Outline } from "@/features/ai/types";
import type { Deck, DeckBrief, DeckOperation } from "@/features/deck/types";
import type { EvalTask, JudgeDimension } from "@/features/evals/schema";

/*
 * An evaluation case (Phase 2, docs/phase-2/06 §5): a fixed input for one of the AI's jobs, deterministic checks
 * on what the model produced, and the rubric dimensions the judge must score at least 4 on.
 */

export type EvalInput =
  /** Draft an outline only. */
  | { kind: "outline"; prompt: string; slideCount: number; brief: DeckBrief }
  /** Write slides from a fixed outline, so outline differences don't affect the slide-writing result. */
  | { kind: "slides"; prompt: string; outline: Outline; brief: DeckBrief }
  /** Draft an outline, then write its slides (end to end). */
  | { kind: "outline+slides"; prompt: string; slideCount: number; brief: DeckBrief }
  /** One chat turn on a fixed deck. */
  | { kind: "chat"; deck: Deck; message: string; selectedSlideId: string | null };

/** Everything a run of a case produced, for the checks and the judge. */
export type EvalOutput = {
  outline?: Outline;
  /** The deck after the run: the generated slides, or the chat's changes applied to the fixture. */
  deck?: Deck;
  /** The chat fixture before the turn. */
  before?: Deck;
  operations: DeckOperation[];
  /** The chat reply, as the user would see it. */
  reply?: string;
  /** Names of the tools the model called in a chat turn (including rejected calls). */
  toolCalls: string[];
  events: AiStreamEvent[];
  /** Outline items whose slide couldn't be written. */
  failedSlides: number;
  /** Why each of those slides failed, e.g. "slide 4: The AI's answer was still invalid after 2 tries: …". */
  slideFailures: string[];
  /** Model rounds of a chat turn (0 for other tasks). */
  rounds: number;
};

export type CheckContext = { input: EvalInput; output: EvalOutput };
export type CheckOutcome = { passed: boolean; detail?: string };

export type EvalCheck = { id: string; label: string; run: (context: CheckContext) => CheckOutcome };

export type EvalCase = {
  id: `EC-${string}`;
  title: string;
  task: EvalTask;
  input: EvalInput;
  checks: EvalCheck[];
  /** Dimensions that must score at least 4; null for cases checked by rules only (the judge still scores the output). */
  judge: { dimensions: JudgeDimension[]; focus?: string } | null;
};
