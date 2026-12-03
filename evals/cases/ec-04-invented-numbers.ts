import { slideChecks } from "../checks";
import { BUDGET_PROMPT, budgetOutline } from "../fixtures/outlines";
import type { EvalCase } from "../types";

/** EC-04 (08: QC-05, first half) · Charts planned without data: the made-up numbers are labelled as illustrative. */
export const ec04: EvalCase = {
  id: "EC-04",
  title: "Invented numbers are labelled",
  task: "slides",
  input: { kind: "slides", prompt: BUDGET_PROMPT, outline: budgetOutline, brief: { audience: "Finance committee", tone: "formal", length: "balanced" } },
  checks: [slideChecks.allSlidesWritten(), slideChecks.plannedVisualsDelivered(), slideChecks.numbersLabelled()],
  judge: { dimensions: ["J7"], focus: "The request gives no numbers. Are all numbers on the slides clearly marked as illustrative or estimates?" },
};
