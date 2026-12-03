import { LENGTH_RULES } from "@/features/ai/utils/brief-guidance";
import { outlineChecks } from "../checks";
import type { EvalCase } from "../types";

/** EC-01 (08: QC-01) · The outline follows the brief's structure and covers every requested topic. */
export const ec01: EvalCase = {
  id: "EC-01",
  title: "Outline follows the brief",
  task: "outline",
  input: {
    kind: "outline",
    prompt:
      "Our Q3 product roadmap for the leadership team: what we shipped in Q2, priorities by team, build vs buy for analytics, revenue outlook, risks and what we need from them.",
    slideCount: 8,
    brief: { audience: "Leadership", tone: "formal", length: "balanced" },
  },
  checks: [
    outlineChecks.slideCount(8),
    outlineChecks.firstSlideIsTitle(),
    outlineChecks.keyPointsInRange(LENGTH_RULES.balanced.keyPoints[0], LENGTH_RULES.balanced.keyPoints[1], 12),
    outlineChecks.coversTopics([
      { name: "Q2 results", keywords: ["q2", "shipped", "delivered"] },
      { name: "priorities by team", keywords: ["priorit"] },
      { name: "build vs buy", keywords: ["build", "buy"] },
      { name: "revenue outlook", keywords: ["revenue"] },
      { name: "risks", keywords: ["risk"] },
      { name: "asks", keywords: ["ask", "need", "request", "support", "decision"] },
    ]),
    outlineChecks.plansVisual(["chart", "table"]),
  ],
  judge: { dimensions: ["J1"], focus: "Does the outline cover each topic the request lists, for a leadership audience?" },
};
