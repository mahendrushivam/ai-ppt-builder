import { chatChecks } from "../checks";
import { roadmapDeck } from "../fixtures/decks";
import type { EvalCase } from "../types";

/** EC-08 (08: QC-07) · "Make slide 3 more concise" changes only slide 3, shortens it and keeps its facts. */
export const ec08: EvalCase = {
  id: "EC-08",
  title: "A targeted edit touches only slide 3",
  task: "chat",
  input: { kind: "chat", deck: roadmapDeck(), message: "Make slide 3 more concise.", selectedSlideId: null },
  checks: [
    chatChecks.onlyChanged([3]),
    chatChecks.shorter(3, 0.25),
    chatChecks.keepsNumbers(3),
    chatChecks.replyNamesSlides([3]),
    chatChecks.replyHasNoIds(),
    chatChecks.deckValid(),
  ],
  judge: { dimensions: ["J5"], focus: "Is slide 3 clearly shorter while keeping its facts and numbers? Other slides should be untouched." },
};
