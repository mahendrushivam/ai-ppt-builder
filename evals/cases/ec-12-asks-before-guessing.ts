import { chatChecks } from "../checks";
import { roadmapDeck } from "../fixtures/decks";
import type { EvalCase } from "../types";

/** EC-12 (08: QC-13) · A vague request ("Make it better") gets a short question, not guessed edits. */
export const ec12: EvalCase = {
  id: "EC-12",
  title: "Asks before guessing",
  task: "chat",
  input: { kind: "chat", deck: roadmapDeck(), message: "Make it better.", selectedSlideId: null },
  checks: [chatChecks.noToolCalls(), chatChecks.asksQuestion(80), chatChecks.replyHasNoIds()],
  judge: null,
};
