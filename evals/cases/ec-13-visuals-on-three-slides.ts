import { chatChecks } from "../checks";
import { roadmapDeck } from "../fixtures/decks";
import type { EvalCase } from "../types";

/** EC-13 (new in M5) · One message adds a chart, a table and a chart to three slides, with the given data. */
export const ec13: EvalCase = {
  id: "EC-13",
  title: "Adds a chart, a table and a chart in one request",
  task: "chat",
  input: {
    kind: "chat",
    deck: roadmapDeck(),
    message:
      "Three changes, keep everything that's already there: on slide 2 add a bar chart of monthly checkouts (April 52,000, May 58,000, June 61,000); on slide 3 add a table of onboarding completion by step (Sign-up 100%, Profile 78%, First project 61%, Invite a teammate 46%); on slide 4 add a line chart of the 3-year cost in ₹ lakh, Build 40, 55, 70 and Buy 30, 45, 60 for Years 1 to 3.",
    selectedSlideId: null,
  },
  checks: [
    chatChecks.hasChart(2, [
      { category: "April", value: 52000 },
      { category: "May", value: 58000 },
      { category: "June", value: 61000 },
    ], { scales: [1, 1000] }),
    chatChecks.hasTable(3, { minRows: 4, contains: ["Sign-up", "Profile", "First project", "Invite", "100", "78", "61", "46"] }),
    chatChecks.hasChart(4, [
      { series: "Build", category: "Year 1", value: 40 },
      { series: "Build", category: "Year 2", value: 55 },
      { series: "Build", category: "Year 3", value: 70 },
      { series: "Buy", category: "Year 1", value: 30 },
      { series: "Buy", category: "Year 2", value: 45 },
      { series: "Buy", category: "Year 3", value: 60 },
    ]),
    chatChecks.keepsText([2, 3, 4]),
    chatChecks.onlyChanged([2, 3, 4]),
    chatChecks.withinRounds(4),
    chatChecks.deckValid(),
  ],
  judge: { dimensions: ["J6"], focus: "Do the new chart, table and chart on slides 2, 3 and 4 fit their data and slides?" },
};
