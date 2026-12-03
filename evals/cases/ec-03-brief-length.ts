import { LENGTH_RULES } from "@/features/ai/utils/brief-guidance";
import { slideChecks } from "../checks";
import { OFFSITE_PROMPT, offsiteOutline } from "../fixtures/outlines";
import type { EvalCase } from "../types";

/** EC-03 (08: QC-03) · The "Brief" text length: few, short bullets, with the detail in the speaker notes. */
export const ec03: EvalCase = {
  id: "EC-03",
  title: "\"Brief\" text length is respected",
  task: "slides",
  input: { kind: "slides", prompt: OFFSITE_PROMPT, outline: offsiteOutline, brief: { audience: "Design team", tone: "friendly", length: "brief" } },
  checks: [
    slideChecks.allSlidesWritten(),
    slideChecks.bulletLength({ bullets: LENGTH_RULES.brief.bullets, words: LENGTH_RULES.brief.words }),
    slideChecks.notesCarryDetail(0.5),
  ],
  judge: { dimensions: ["J5"], focus: "Are the slides short and scannable, as the 'brief' text length asks?" },
};
