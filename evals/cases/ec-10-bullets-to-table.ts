import { chatChecks } from "../checks";
import { Q2_RESULTS, roadmapDeck } from "../fixtures/decks";
import type { EvalCase } from "../types";

/** EC-10 (08: QC-09) · Bullets become a table that keeps every team and number. */
export const ec10: EvalCase = {
  id: "EC-10",
  title: "Bullets become a faithful table",
  task: "chat",
  input: { kind: "chat", deck: roadmapDeck(), message: "Turn the bullets on slide 2 into a table with the columns Team, What shipped and Impact.", selectedSlideId: null },
  checks: [
    chatChecks.hasTable(2, { minRows: Q2_RESULTS.length, contains: Q2_RESULTS.flatMap((result) => [result.team, ...result.numbers]) }),
    chatChecks.onlyChanged([2]),
    chatChecks.noRejectedCalls(),
    chatChecks.deckValid(),
  ],
  judge: { dimensions: ["J5", "J6"], focus: "Is slide 2's table faithful to the bullets it replaced, and easy to read?" },
};
