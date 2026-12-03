import { chatChecks } from "../checks";
import { Q2_RESULTS, roadmapDeck } from "../fixtures/decks";
import type { EvalCase } from "../types";

/** EC-14 (new in M5) · Summary tables on three slides at once, each faithful to its slide's bullets. */
export const ec14: EvalCase = {
  id: "EC-14",
  title: "Adds summary tables to three slides",
  task: "chat",
  input: {
    kind: "chat",
    deck: roadmapDeck(),
    message: "Add a table that summarises the bullets to each of slides 2, 5 and 6, with one row per bullet. Keep the bullets.",
    selectedSlideId: null,
  },
  checks: [
    chatChecks.hasTable(2, { minRows: 4, contains: Q2_RESULTS.flatMap((result) => [result.team, ...result.numbers]) }),
    chatChecks.hasTable(5, { minRows: 4, contains: ["Growth", "Data", "Payments", "Mobile", "99.95"] }),
    chatChecks.hasTable(6, { minRows: 4, contains: ["6", "31"] }),
    chatChecks.keepsText([2, 5, 6]),
    chatChecks.onlyChanged([2, 5, 6]),
    chatChecks.withinRounds(4),
    chatChecks.deckValid(),
  ],
  judge: { dimensions: ["J5", "J6"], focus: "Does each new table summarise its own slide's bullets faithfully, without repeating them awkwardly?" },
};
