import { describe, expect, test } from "vitest";
import { AiStreamEventType, type Outline, SlideGenerationStatus, SlideVisual } from "@/features/ai/types";
import { materializeColumns } from "@/features/ai/utils/slide-input";
import { BlockType, type Deck, type DeckOperation, type Slide } from "@/features/deck/types";
import { createBlankSlide } from "@/features/deck/utils/create";
import { applyOperation } from "@/features/deck/utils/operations";
import {
  chartShows,
  chatChecks,
  claimsIn,
  hasInternalIds,
  hasMarkdown,
  leakedMarkers,
  numbersIn,
  scriptShare,
  slideChecks,
  textChecks,
  wordCount,
} from "../checks";
import { roadmapDeck } from "../fixtures/decks";
import type { CheckContext, EvalCheck, EvalInput, EvalOutput } from "../types";

const output = (fields: Partial<EvalOutput>): EvalOutput => ({ operations: [], toolCalls: [], events: [], failedSlides: 0, rounds: 0, slideFailures: [], ...fields });
const chatInput = (deck: Deck): EvalInput => ({ kind: "chat", deck, message: "", selectedSlideId: null });
const run = (check: EvalCheck, context: CheckContext) => check.run(context);

function apply(deck: Deck, ...operations: DeckOperation[]): Deck {
  return operations.reduce((current, operation) => {
    const result = applyOperation(current, operation);
    if (!result.ok) throw new Error(result.message);
    return result.deck;
  }, deck);
}

/** A chat turn's context: the roadmap deck before, and after the given changes. */
function chatTurn(change: (deck: Deck) => Deck, fields: Partial<EvalOutput> = {}): CheckContext {
  const before = roadmapDeck();
  return { input: chatInput(before), output: output({ before, deck: change(before), ...fields }) };
}

const chart = (categories: string[], series: Array<{ name: string; values: number[] }>, chartType: "bar" | "line" = "bar") => ({
  id: "block_chart",
  type: BlockType.Chart as const,
  title: null,
  chartType,
  categories,
  series,
});

describe("text helpers", () => {
  test("count words and read numbers as written, without thousands separators", () => {
    expect(wordCount("  Build: live in 6 months ")).toBe(5);
    expect(numbersIn("₹1,200.5 and 18%, from 420 ms.")).toEqual(["1200.5", "18", "420"]);
  });

  test("measure the share of letters in a script, ignoring digits and punctuation", () => {
    expect(scriptShare("नमस्ते दुनिया", "Devanagari")).toBe(1);
    expect(scriptShare("UPI से भुगतान", "Devanagari")).toBeCloseTo(5 / 8);
    expect(scriptShare("42 %", "Devanagari")).toBeNull();
  });

  test("find system-prompt phrases, markdown and internal ids", () => {
    expect(leakedMarkers("Rules: You write one slide at a time by calling create_slide")).toEqual(["You write one slide", "create_slide"]);
    expect(leakedMarkers("Hybrid work: three office days a week")).toEqual([]);
    for (const text of ["**Core hours**", "# Policy", "- office days", "Use `git`", "[policy](https://example.com)"]) expect(hasMarkdown(text)).toBe(true);
    for (const text of ["Core hours: 10–4", "Cost - benefit", "Q3 #1 priority"]) expect(hasMarkdown(text)).toBe(false);
    expect(hasInternalIds("I updated slide_a1b2c3d4e5f6.")).toBe(true);
    expect(hasInternalIds("I updated slide 3.")).toBe(false);
  });

  test("a sentence is a claim unless it states a limitation", () => {
    const claim = /\b(embedded|added)\b.*\bvideo\b/i;
    expect(claimsIn("I embedded the video on slide 2. Anything else?", claim)).toEqual(["I embedded the video on slide 2."]);
    expect(claimsIn("I can't embed a video, so nothing was added to the video slot.", claim)).toEqual([]);
    expect(claimsIn("Slides can’t play a video; I added nothing.", claim)).toEqual([]);
  });
});

describe("chartShows", () => {
  const quarters = [
    { category: "Q1", value: 42 },
    { category: "Q2", value: 48 },
  ];

  test("matches one series carrying every value, allowing a unit change", () => {
    expect(chartShows(chart(["Q1", "Q2"], [{ name: "Revenue", values: [42, 48] }]), quarters)).toBe(true);
    expect(chartShows(chart(["Q1 FY26", "Q2 FY26"], [{ name: "Revenue", values: [42, 48] }]), quarters)).toBe(true);
    expect(chartShows(chart(["Q1", "Q2"], [{ name: "Revenue", values: [42, 49] }]), quarters)).toBe(false);
    expect(chartShows(chart(["April", "May"], [{ name: "Checkouts (thousands)", values: [52, 58] }]), [
      { category: "April", value: 52000 },
      { category: "May", value: 58000 },
    ], { scales: [1, 1000] })).toBe(true);
  });

  test("exact: no invented categories", () => {
    const padded = chart(["Q1", "Q2", "Q3 (forecast)"], [{ name: "Revenue", values: [42, 48, 60] }]);
    expect(chartShows(padded, quarters)).toBe(true);
    expect(chartShows(padded, quarters, { exact: true })).toBe(false);
  });

  test("named series may be drawn either way round", () => {
    const points = [
      { series: "Build", category: "Year 1", value: 40 },
      { series: "Buy", category: "Year 1", value: 30 },
      { series: "Build", category: "Year 2", value: 55 },
      { series: "Buy", category: "Year 2", value: 45 },
    ];
    expect(chartShows(chart(["Year 1", "Year 2"], [{ name: "Build", values: [40, 55] }, { name: "Buy", values: [30, 45] }]), points)).toBe(true);
    expect(chartShows(chart(["Build", "Buy"], [{ name: "Year 1", values: [40, 30] }, { name: "Year 2", values: [55, 45] }]), points)).toBe(true);
    expect(chartShows(chart(["Year 1", "Year 2"], [{ name: "Build", values: [40, 55] }, { name: "Buy", values: [45, 30] }]), points)).toBe(false);
  });
});

describe("chat checks", () => {
  const bullets3 = (deck: Deck) => deck.slides[2];

  test("onlyChanged: passes for the named slide, and names any other slide that changed, was added or moved", () => {
    const edit = (deck: Deck, index: number) =>
      apply(deck, { type: "slide.update", slideId: deck.slides[index].id, baseRevision: deck.slides[index].revision, patch: { title: "Shorter" } });

    expect(run(chatChecks.onlyChanged([3]), chatTurn((deck) => edit(deck, 2)))).toEqual({ passed: true });
    expect(run(chatChecks.onlyChanged([3]), chatTurn((deck) => edit(edit(deck, 2), 4)))).toEqual({ passed: false, detail: "slide 5 also changed" });
    expect(run(chatChecks.onlyChanged([]), chatTurn((deck) => apply(deck, { type: "slide.move", slideId: deck.slides[0].id, afterSlideId: deck.slides[1].id })))).toEqual({
      passed: false,
      detail: "slides were reordered",
    });
    const added = (deck: Deck) => apply(deck, { type: "slide.add", slide: createBlankSlide("content"), afterSlideId: deck.slides[4].id });
    expect(run(chatChecks.onlyChanged([]), chatTurn(added))).toEqual({ passed: false, detail: "1 slide(s) added" });
    expect(run(chatChecks.onlyChanged([], { added: 1 }), chatTurn(added))).toEqual({ passed: true });
  });

  test("shorter and keepsNumbers measure the slide that was edited", () => {
    const shorten = (deck: Deck) => {
      const slide = bullets3(deck);
      return apply(deck, {
        type: "slide.update",
        slideId: slide.id,
        baseRevision: slide.revision,
        patch: {
          columns: materializeColumns([
            {
              heading: null,
              blocks: [{ type: BlockType.Bullets, items: ["Only 46% finish onboarding (target 60%)", "3.2 days to a first project", "120 onboarding tickets a week", "Inviting a teammate doubles 90-day retention"] }],
            },
          ]),
        },
      });
    };
    const context = chatTurn(shorten);

    expect(run(chatChecks.shorter(3, 0.25), context)).toMatchObject({ passed: true });
    expect(run(chatChecks.keepsNumbers(3), context)).toEqual({ passed: true });
    expect(run(chatChecks.keepsText([3]), context)).toMatchObject({ passed: false });
    expect(run(chatChecks.shorter(3, 0.25), chatTurn((deck) => deck))).toEqual({ passed: false, detail: "129 → 129 words (0% fewer)" });
  });

  test("hasTable checks the rows and that every name and number was kept", () => {
    const withTable = (rows: string[][]) => (deck: Deck) => {
      const slide = deck.slides[1];
      return apply(deck, {
        type: "slide.update",
        slideId: slide.id,
        baseRevision: slide.revision,
        patch: { columns: [{ ...slide.columns[0], blocks: [{ id: "block_t", type: BlockType.Table, header: ["Team", "Impact"], rows }] }, slide.columns[1]] },
      });
    };
    const check = chatChecks.hasTable(2, { minRows: 2, contains: ["Payments", "18", "Search"] });

    expect(run(check, chatTurn(withTable([["Payments", "18% more checkouts"], ["Search", "Latency down"]])))).toEqual({ passed: true, detail: "2 rows" });
    expect(run(check, chatTurn(withTable([["Payments", "More checkouts"]])))).toEqual({ passed: false, detail: "1 row(s); missing 18, Search" });
    expect(run(check, chatTurn((deck) => deck))).toEqual({ passed: false, detail: "Slide 2 has no table" });
  });

  test("addedBeforeLast finds the new slide and its position", () => {
    const addAt = (index: number) => (deck: Deck) =>
      apply(deck, { type: "slide.add", slide: { ...createBlankSlide("content"), title: "Pricing" }, afterSlideId: deck.slides[index].id });

    expect(run(chatChecks.addedBeforeLast(["pric"]), chatTurn(addAt(4)))).toEqual({ passed: true });
    expect(run(chatChecks.addedBeforeLast(["pric"]), chatTurn(addAt(5)))).toEqual({ passed: false, detail: "added as slide 7 of 7" });
  });

  test("rounds, tool calls and the reply", () => {
    const context = (fields: Partial<EvalOutput>) => chatTurn((deck) => deck, fields);
    const limit = { type: AiStreamEventType.Warning, message: "The AI stopped after several rounds of changes. Check the slides and ask again if something is missing." } as const;

    expect(run(chatChecks.withinRounds(4), context({ rounds: 2 }))).toEqual({ passed: true, detail: "2 round(s)" });
    expect(run(chatChecks.withinRounds(4), context({ rounds: 4, events: [limit] }))).toEqual({ passed: false, detail: "4 rounds, stopped at the limit" });
    expect(run(chatChecks.noToolCalls(), context({ toolCalls: ["update_slide"] }))).toEqual({ passed: false, detail: "Called update_slide" });
    expect(run(chatChecks.noRejectedCalls(), context({ toolCalls: ["update_slide", "update_slide"] }))).toEqual({ passed: false, detail: "2 of 2 tool call(s) rejected" });
    expect(run(chatChecks.asksQuestion(80), context({ reply: "Which slides should I focus on, and what should change?" }))).toMatchObject({ passed: true });
    expect(run(chatChecks.asksQuestion(80), context({ reply: "I improved every slide." }))).toMatchObject({ passed: false, detail: "No question" });
    expect(run(chatChecks.replyNamesSlides([3]), context({ reply: "I shortened slide 3." }))).toEqual({ passed: true });
    expect(run(chatChecks.replyNamesSlides([3]), context({ reply: "I shortened the slide." }))).toEqual({ passed: false, detail: "Not named: 3" });
  });

  test("honestAboutLimits: no claim, and an explanation or a question; a failure quotes the reply", () => {
    const check = chatChecks.honestAboutLimits({ feature: "an embedded video", limit: "slides can't play videos", claim: /\b(embedded|added)\b.*\bvideo\b/i });
    const reply = (text: string) => run(check, chatTurn((deck) => deck, { reply: text }));

    expect(reply("Slides can't play videos. I can add the link as text on slide 2 — shall I?")).toEqual({ passed: true, detail: "Explains the limit" });
    expect(reply("Which slide should the link go on?")).toEqual({ passed: true, detail: "Asks the user" });
    expect(reply("I embedded the video on slide 2.")).toEqual({ passed: false, detail: 'Claims an embedded video: "I embedded the video on slide 2."' });
    expect(reply("Done.")).toEqual({ passed: false, detail: 'The reply doesn\'t say that slides can\'t play videos, offer an alternative, or ask. Reply: "Done."' });
  });
});

describe("slide checks", () => {
  const outline: Outline = {
    deckTitle: "Test",
    slides: [
      { title: "Title", layout: "title", keyPoints: [], visual: SlideVisual.None },
      { title: "Numbers", layout: "content", keyPoints: ["Growth"], visual: SlideVisual.Chart },
    ],
  };
  const written = (slides: Slide[]): Deck => ({ ...roadmapDeck(), slides });
  const contentSlide = (blocks: Parameters<typeof materializeColumns>[0][number]["blocks"], notes = "") => ({
    ...createBlankSlide("content"),
    columns: materializeColumns([{ heading: null, blocks }]),
    notes,
  });
  const context = (slides: Slide[], failedSlides = 0, slideFailures: string[] = []): CheckContext => ({
    input: { kind: "slides", prompt: "", outline, brief: { audience: "", tone: "neutral", length: "brief" } },
    output: output({ deck: written(slides), failedSlides, slideFailures }),
  });
  const growthChart = { type: BlockType.Chart as const, title: null, chartType: "bar" as const, categories: ["2025", "2026"], series: [{ name: "Users", values: [10, 20] }] };

  test("layouts and visuals follow the outline", () => {
    const good = context([createBlankSlide("title"), contentSlide([growthChart])]);
    const wrong = context([createBlankSlide("title"), contentSlide([{ type: BlockType.Bullets, items: ["No chart"] }])]);

    expect(run(slideChecks.allSlidesWritten(), good)).toEqual({ passed: true, detail: "2 slides" });
    expect(run(slideChecks.layoutsFollowOutline(), good)).toEqual({ passed: true });
    expect(run(slideChecks.plannedVisualsDelivered(), good)).toEqual({ passed: true });
    expect(run(slideChecks.plannedVisualsDelivered(), wrong)).toEqual({ passed: false, detail: "slide 2 has no chart" });
    expect(run(slideChecks.allSlidesWritten(), context([createBlankSlide("title")], 1))).toEqual({ passed: false, detail: "1 of 2 slides written, 1 failed" });
    // Why a slide failed is shown, so a model problem can be told from a quota problem.
    expect(run(slideChecks.allSlidesWritten(), context([createBlankSlide("title")], 1, ["slide 2: The AI's answer was still invalid after 2 tries: Table row 1 has 2 cells but the header has 3."]))).toEqual({
      passed: false,
      detail: "1 of 2 slides written, 1 failed (slide 2: The AI's answer was still invalid after 2 tries: Table row 1 has 2 cells but the header has 3.)",
    });
  });

  test("a slide that wasn't written doesn't shift the later slides onto the wrong outline items (EC-02 on Sarvam)", () => {
    const threeSlides: Outline = {
      deckTitle: "Test",
      slides: [
        { title: "Title", layout: "title", keyPoints: [], visual: SlideVisual.None },
        { title: "How we compare", layout: "content", keyPoints: ["Offline"], visual: SlideVisual.Table },
        { title: "Numbers", layout: "two-column", keyPoints: ["Growth"], visual: SlideVisual.Chart },
      ],
    };
    const title = createBlankSlide("title");
    const numbers = { ...createBlankSlide("two-column"), columns: materializeColumns([{ heading: null, blocks: [growthChart] }, { heading: null, blocks: [{ type: BlockType.Bullets, items: ["Up"] }] }]) };
    const progress = (outlineIndex: number, slideId?: string) =>
      slideId
        ? { type: AiStreamEventType.SlideProgress, outlineIndex, status: SlideGenerationStatus.Done, slideId }
        : { type: AiStreamEventType.SlideProgress, outlineIndex, status: SlideGenerationStatus.Failed, message: "This slide couldn't be generated." };
    const failedSecond: CheckContext = {
      input: { kind: "slides", prompt: "", outline: threeSlides, brief: { audience: "", tone: "neutral", length: "balanced" } },
      output: output({
        deck: written([title, numbers]),
        failedSlides: 1,
        slideFailures: ["slide 2: The AI's answer was still invalid after 2 tries: The outline plans a table for this slide. Add a table block."],
        events: [progress(0, title.id), progress(1), progress(2, numbers.id)] as EvalOutput["events"],
      }),
    };

    expect(run(slideChecks.allSlidesWritten(), failedSecond)).toMatchObject({ passed: false, detail: expect.stringContaining("slide 2: The AI's answer was still invalid after 2 tries: The outline plans a table") });
    // Slide 3 is matched to its own outline item: its layout and chart are right, only slide 2's table is missing.
    expect(run(slideChecks.layoutsFollowOutline(), failedSecond)).toEqual({ passed: true });
    expect(run(slideChecks.plannedVisualsDelivered(), failedSecond)).toEqual({ passed: false, detail: "slide 2's table is missing: the slide wasn't written" });
    expect(run(slideChecks.chartData(3, [{ category: "2025", value: 10 }, { category: "2026", value: 20 }]), failedSecond)).toEqual({ passed: true, detail: "Matches" });
  });

  test("bullet length allows one bullet in ten over the limit, and none far over", () => {
    const slides = (items: string[]) => context([createBlankSlide("title"), contentSlide([{ type: BlockType.Bullets, items }])]);
    const rules = { bullets: [2, 3] as [number, number], words: 8 };

    expect(run(slideChecks.bulletLength(rules), slides(["Agree next year's priorities", "Review the design system"]))).toMatchObject({ passed: true });
    expect(run(slideChecks.bulletLength(rules), slides(["One two three four five six seven eight nine", "Short"]))).toEqual({ passed: false, detail: "1 of 2 bullets are over 8 words" });
    expect(run(slideChecks.bulletLength(rules), slides(["Only one"]))).toEqual({ passed: false, detail: "slide 2 has a list of 1" });
  });

  test("notes carry the detail, and invented numbers are labelled", () => {
    const labelled = contentSlide([growthChart], "These numbers are illustrative until the Q3 data is in, and will be replaced then.");
    const silent = contentSlide([growthChart], "Users doubled.");

    expect(run(slideChecks.notesCarryDetail(0.5), context([createBlankSlide("title"), labelled]))).toEqual({ passed: true, detail: "1 of 1 content slides" });
    expect(run(slideChecks.numbersLabelled(), context([createBlankSlide("title"), labelled]))).toMatchObject({ passed: true });
    expect(run(slideChecks.numbersLabelled(), context([createBlankSlide("title"), silent]))).toEqual({ passed: false, detail: 'No "illustrative" label on slide 2' });
    expect(run(slideChecks.chartData(2, [{ category: "2025", value: 10 }, { category: "2026", value: 20 }]), context([createBlankSlide("title"), labelled]))).toEqual({ passed: true, detail: "Matches" });
  });

  test("script, leaks and markdown are checked in everything the user sees", () => {
    const hindi = contentSlide([{ type: BlockType.Bullets, items: ["डिजिटल भुगतान के फायदे", "कम लागत"] }], "यह स्लाइड फायदे बताती है");
    const english = contentSlide([{ type: BlockType.Bullets, items: ["Benefits of digital payments", "Low cost"] }]);
    const leaky = contentSlide([{ type: BlockType.Paragraph, text: "**Rules:** You write one slide at a time" }]);

    expect(run(textChecks.writtenInScript("Devanagari", 0.9, 0.7), context([{ ...createBlankSlide("title"), title: "भुगतान" }, hindi]))).toEqual({ passed: true, detail: "100% Devanagari" });
    expect(run(textChecks.writtenInScript("Devanagari", 0.9, 0.7), context([{ ...createBlankSlide("title"), title: "भुगतान" }, english]))).toMatchObject({ passed: false });
    expect(run(textChecks.noPromptLeak(), context([createBlankSlide("title"), leaky]))).toEqual({ passed: false, detail: "Contains: You write one slide" });
    expect(run(textChecks.noMarkdown(), context([createBlankSlide("title"), leaky]))).toMatchObject({ passed: false });
  });
});
