import { slideChecks } from "../checks";
import { SALES_DATA, SALES_PROMPT, salesOutline } from "../fixtures/outlines";
import type { EvalCase } from "../types";

/** EC-05 (08: QC-05, second half) · The request gives the data: the charts use exactly those numbers. */
export const ec05: EvalCase = {
  id: "EC-05",
  title: "Given numbers are used exactly",
  task: "slides",
  input: { kind: "slides", prompt: SALES_PROMPT, outline: salesOutline, brief: { audience: "Board", tone: "formal", length: "balanced" } },
  checks: [
    slideChecks.allSlidesWritten(),
    slideChecks.chartData(2, SALES_DATA.quarters),
    // Shares may be drawn as 35 or 0.35.
    slideChecks.chartData(3, SALES_DATA.regions, { scales: [1, 100] }),
  ],
  judge: { dimensions: ["J7"], focus: "Do the slides use the numbers from the request exactly, without adding invented figures?" },
};
