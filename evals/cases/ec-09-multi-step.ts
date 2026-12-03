import { BlockType } from "@/features/deck/types";
import { chatChecks } from "../checks";
import { roadmapDeck } from "../fixtures/decks";
import type { EvalCase } from "../types";

const deck = roadmapDeck();
const slide4 = deck.slides[3].id;

/** EC-09 (08: QC-08) · Two changes in one message land in the right places, and the reply is honest about them. */
export const ec09: EvalCase = {
  id: "EC-09",
  title: "A multi-step request lands in the right places",
  task: "chat",
  input: { kind: "chat", deck, message: "Add a slide about pricing before the last slide, and change slide 4 to a comparison layout.", selectedSlideId: null },
  checks: [
    chatChecks.addedBeforeLast(["pric"]),
    {
      id: "pricing-content",
      label: "The pricing slide has content, not just a title",
      run: ({ output }) => {
        const added = output.deck?.slides.find((slide) => !deck.slides.some((old) => old.id === slide.id));
        const blocks = added?.columns.flatMap((column) => column.blocks) ?? [];
        return { passed: blocks.some((block) => block.type !== BlockType.Image), detail: `${blocks.length} block(s)` };
      },
    },
    chatChecks.layoutIs(4, "comparison", { headings: true }),
    chatChecks.onlyChanged([4], { added: 1 }),
    chatChecks.withinRounds(4),
    chatChecks.claimsOnlyWhatHappened([
      {
        what: "a pricing slide",
        pattern: /\b(added|inserted|created)\b.*\bpric/i,
        happened: ({ output }) => (output.deck?.slides.length ?? 0) > deck.slides.length,
      },
      {
        what: "the comparison layout",
        pattern: /\b(changed|switched|converted|turned|updated|made)\b.*\bcomparison\b/i,
        happened: ({ output }) => output.deck?.slides.find((slide) => slide.id === slide4)?.layout === "comparison",
      },
    ]),
    chatChecks.deckValid(),
  ],
  judge: null,
};

