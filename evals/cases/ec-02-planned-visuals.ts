import { chatChecks, slideChecks, textChecks } from "../checks";
import { LAUNCH_PROMPT, launchOutline } from "../fixtures/outlines";
import type { EvalCase } from "../types";

/** EC-02 (08: QC-02) · Every slide follows its outline item, and each planned chart, table and image is delivered. */
export const ec02: EvalCase = {
  id: "EC-02",
  title: "Planned visuals are delivered",
  task: "slides",
  input: { kind: "slides", prompt: LAUNCH_PROMPT, outline: launchOutline, brief: { audience: "Investors", tone: "persuasive", length: "balanced" } },
  checks: [slideChecks.allSlidesWritten(), slideChecks.layoutsFollowOutline(), slideChecks.plannedVisualsDelivered(), chatChecks.deckValid(), textChecks.noMarkdown()],
  judge: { dimensions: ["J6"], focus: "Does each chart, table and image suit the slide it is on, with sensible data?" },
};
