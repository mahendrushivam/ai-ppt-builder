import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { AiPhase, type AiStreamEvent, AiStreamEventType, type Outline, SlideGenerationStatus } from "@/features/ai/types";
import { type BlockOfType, BlockType, type Deck, type DeckBrief, type DeckOperation, type Slide } from "@/features/deck/types";
import { createDeck } from "@/features/deck/utils/create";
import { applyOperation } from "@/features/deck/utils/operations";
import { getAiMode } from "@/lib/env";
import type { FindImage } from "@/services/images/openverse";
import { ImageSearchStatus } from "@/services/images/types";
import { bullets, contentSlide, deckWith } from "@/testing/fixtures";
import { mockSarvamRounds, sarvamSse } from "@/testing/msw/sarvam";
import { runChatTurn } from "../../agents/chat-agent";
import { createOutline } from "../../agents/outline-agent";
import { generateSlides } from "../../agents/slide-generator";
import { mockResponseBody } from "../mock-model";

/*
 * Mock mode runs the REAL agents (validation, tool loop, streaming); only the model is replaced.
 * MSW fails the test on any unhandled network request, so these tests also prove that mock mode
 * never calls Sarvam.
 */

const findNothing: FindImage = async () => ({ status: ImageSearchStatus.NotFound });
const PROMPT = "Our Q3 product roadmap for the leadership team: what shipped, priorities, risks";

beforeEach(() => {
  vi.stubEnv("AI_MODE", "mock");
  vi.stubEnv("AI_MOCK_LATENCY_MS", "0");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

function eventsOfType<T extends AiStreamEventType>(events: AiStreamEvent[], type: T) {
  return events.filter((event): event is Extract<AiStreamEvent, { type: T }> => event.type === type);
}

function operations(events: AiStreamEvent[]): DeckOperation[] {
  return eventsOfType(events, AiStreamEventType.Operation).map((event) => event.operation);
}

async function draftOutline(slideCount: number): Promise<Outline> {
  const result = await createOutline({ prompt: PROMPT, slideCount, signal: new AbortController().signal, retryDelayMs: 0 });
  if (!result.ok) throw new Error(result.failure.message);
  return result.outline;
}

describe("AI_MODE", () => {
  test("is live unless set to mock, and rejects anything else", () => {
    vi.stubEnv("AI_MODE", "");
    expect(getAiMode()).toBe("live");
    vi.stubEnv("AI_MODE", " Mock ");
    expect(getAiMode()).toBe("mock");
    vi.stubEnv("AI_MODE", "fake");
    expect(() => getAiMode()).toThrow('AI_MODE must be "live" or "mock"');
  });

  test("mock is refused in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(() => getAiMode()).toThrow("refused when NODE_ENV=production");
  });

  test("live still calls Sarvam", async () => {
    vi.stubEnv("AI_MODE", "live");
    vi.stubEnv("SARVAM_API_KEY", "test-key");
    const outline = { deckTitle: "Live", slides: [{ title: "Live", layout: "title", keyPoints: [], visual: "none" }] };
    const sarvam = mockSarvamRounds(
      sarvamSse([{ toolCall: { id: "c1", name: "create_outline", arguments: JSON.stringify(outline) } }, { finish: "tool_calls" }]),
    );

    await createOutline({ prompt: "Live test", slideCount: 1, signal: new AbortController().signal, retryDelayMs: 0 });

    expect(sarvam.requests).toHaveLength(1);
  });
});

describe("mock outline", () => {
  test("has exactly the requested number of slides for every allowed count", async () => {
    for (let count = 1; count <= 12; count++) {
      const outline = await draftOutline(count);
      expect(outline.slides).toHaveLength(count);
      expect(outline.slides[0].layout).toBe("title");
    }
  });

  test("takes its title from the prompt and plans a mix of visuals", async () => {
    const outline = await draftOutline(8);

    expect(outline.deckTitle).toBe("Our Q3 Product Roadmap for the Leadership Team");
    expect(new Set(outline.slides.map((slide) => slide.visual))).toEqual(new Set(["none", "image", "chart", "table"]));
    expect(outline.slides.at(-1)?.title).toBe("Next steps");
  });
});

describe("mock brief", () => {
  test("writes for the audience, tone and length asked for", async () => {
    const write = async (brief: DeckBrief) => {
      const outline = await createOutline({ prompt: PROMPT, slideCount: 3, brief, signal: new AbortController().signal, retryDelayMs: 0 });
      if (!outline.ok) throw new Error(outline.failure.message);
      const events: AiStreamEvent[] = [];
      await generateSlides({ prompt: PROMPT, outline: outline.outline, outlineIndexes: [0, 1], afterSlideId: null, brief, signal: new AbortController().signal, emit: (event) => events.push(event), retryDelayMs: 0, findImage: findNothing });
      return { outline: outline.outline, slides: operations(events).flatMap((operation) => (operation.type === "slide.add" ? [operation.slide] : [])) };
    };

    const brief = await write({ audience: "Leadership", tone: "formal", length: "brief" });
    const detailed = await write({ audience: "", tone: "friendly", length: "detailed" });

    expect(brief.slides[0].subtitle).toBe("Prepared for Leadership");
    expect(brief.outline.slides[1].keyPoints.length).toBeLessThanOrEqual(3);
    expect(detailed.outline.slides[1].keyPoints.length).toBeGreaterThanOrEqual(3);
    const bulletsOf = (slide: Slide) => slide.columns.flatMap((column) => column.blocks.flatMap((block) => (block.type === BlockType.Bullets ? block.items.map((item) => item.text) : [])));
    expect(bulletsOf(brief.slides[1])).toEqual(brief.outline.slides[1].keyPoints); // brief: the key points as they are
    expect(bulletsOf(detailed.slides[1])[0]).toMatch(/here is what that means for you, and the context needed to act on it$/);
  });
});

describe("mock slide generation", () => {
  test("writes every slide of a 12-slide outline with its planned layout and visual", async () => {
    const outline = await draftOutline(12);
    const events: AiStreamEvent[] = [];

    await generateSlides({
      prompt: PROMPT,
      outline,
      outlineIndexes: outline.slides.map((_, index) => index),
      afterSlideId: null,
      signal: new AbortController().signal,
      emit: (event) => events.push(event),
      retryDelayMs: 0,
      findImage: findNothing,
    });

    const progress = eventsOfType(events, AiStreamEventType.SlideProgress);
    expect(progress.filter((event) => event.status === SlideGenerationStatus.Failed)).toEqual([]);
    expect(progress.filter((event) => event.status === SlideGenerationStatus.Done)).toHaveLength(12);
    expect(events.at(-1)).toEqual({ type: AiStreamEventType.Done });

    const slides = operations(events).flatMap((operation) => (operation.type === "slide.add" ? [operation.slide] : []));
    slides.forEach((slide, index) => expect(slide.layout).toBe(outline.slides[index].layout));
    const blockTypes = new Set(slides.flatMap((slide) => slide.columns.flatMap((column) => column.blocks.map((block) => block.type))));
    expect(blockTypes).toEqual(new Set([BlockType.Bullets, BlockType.Chart, BlockType.Table, BlockType.Image]));
  });
});

describe("mock end to end", () => {
  test("outline → slides → chat: making a generated slide concise shortens it and keeps its image", async () => {
    const outline = await draftOutline(4);
    const generated: AiStreamEvent[] = [];
    await generateSlides({
      prompt: PROMPT,
      outline,
      outlineIndexes: [0, 1, 2, 3],
      afterSlideId: null,
      signal: new AbortController().signal,
      emit: (event) => generated.push(event),
      retryDelayMs: 0,
      findImage: findNothing,
    });
    let deck: Deck = createDeck({ title: outline.deckTitle });
    for (const operation of operations(generated)) {
      const result = applyOperation(deck, operation);
      if (!result.ok) throw new Error(result.message);
      deck = result.deck;
    }

    const events: AiStreamEvent[] = [];
    await runChatTurn({
      deck,
      messages: [{ role: "user", content: "Make slide 2 more concise" }],
      selectedSlideId: null,
      signal: new AbortController().signal,
      emit: (event) => events.push(event),
      retryDelayMs: 0,
      findImage: findNothing,
    });

    const [update] = operations(events);
    expect(update?.type).toBe("slide.update");
    const result = applyOperation(deck, update);
    if (!result.ok) throw new Error(result.message);
    const [before, after] = [deck.slides[1], result.deck.slides[1]];
    const textOf = (slide: typeof before) =>
      slide.columns.flatMap((column) => column.blocks.flatMap((block) => (block.type === BlockType.Bullets ? block.items.map((item) => item.text) : [])));
    expect(textOf(after).join(" ").length).toBeLessThan(textOf(before).join(" ").length);
    // Shortened at the clause break, never ending on a dangling "with" or "the".
    expect(textOf(after)).toEqual(["Current state in one line", "What is working well", "What needs attention"]);
    expect(after.columns[0].blocks.map((block) => block.type)).toEqual([BlockType.Bullets, BlockType.Image]);
    expect(eventsOfType(events, AiStreamEventType.Message).at(-1)?.text).toBe("Updated slide 2.");
  });
});

describe("mock chat", () => {
  const deck = deckWith(
    contentSlide("slide_aaa", [bullets("b1", ["Self-serve onboarding for every new customer in the first week", "Faster rollout"])]),
    contentSlide("slide_bbb", [bullets("b2", ["Hiring plan"])]),
    contentSlide("slide_ccc", [bullets("b3", ["Asks"])]),
  );

  async function chat(message: string, selectedSlideId: string | null = null) {
    const events: AiStreamEvent[] = [];
    await runChatTurn({
      deck,
      messages: [{ role: "user", content: message }],
      selectedSlideId,
      signal: new AbortController().signal,
      emit: (event) => events.push(event),
      retryDelayMs: 0,
      findImage: findNothing,
    });
    const reply = eventsOfType(events, AiStreamEventType.Message).at(-1)?.text ?? "";
    return { events, operations: operations(events), reply };
  }

  test("deletes a slide by number and says so", async () => {
    const { operations: ops, reply, events } = await chat("Delete slide 2");

    expect(ops).toEqual([{ type: "slide.delete", slideId: "slide_bbb", baseRevision: 0 }]);
    expect(reply).toBe("Deleted slide 2.");
    expect(eventsOfType(events, AiStreamEventType.Status).map((event) => event.phase)).toContain(AiPhase.Thinking);
  });

  test("adds a slide about a topic before the last slide", async () => {
    const { operations: ops, reply } = await chat("Add a slide about pricing before the last slide");

    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({ type: "slide.add", afterSlideId: "slide_bbb", slide: { title: "Pricing", layout: "content" } });
    expect(reply).toBe("Added slide 3.");
  });

  test("makes the selected slide more concise", async () => {
    const { operations: ops } = await chat("Make this slide more concise", "slide_aaa");

    expect(ops).toHaveLength(1);
    const [update] = ops;
    if (update.type !== "slide.update") throw new Error(`expected slide.update, got ${update.type}`);
    const [block] = update.patch.columns?.[0].blocks ?? [];
    if (block?.type !== BlockType.Bullets) throw new Error("expected a bullets block");
    expect(block.items.map((item) => item.text)).toEqual(["Self-serve onboarding for every new customer", "Faster rollout"]);
  });

  test("keeps tables, charts and images when making a slide concise", async () => {
    const chart: BlockOfType<BlockType.Chart> = {
      id: "chart_1",
      type: BlockType.Chart,
      title: "Illustrative numbers",
      chartType: "bar",
      categories: ["Q1", "Q2", "Q3"],
      series: [{ name: "Revenue", values: [12, 18, 23] }],
    };
    const withChart = deckWith(
      contentSlide("slide_ddd", [bullets("b4", ["Revenue grew in every single quarter of the year so far"]), chart]),
    );
    const events: AiStreamEvent[] = [];
    await runChatTurn({
      deck: withChart,
      messages: [{ role: "user", content: "Make slide 1 more concise" }],
      selectedSlideId: null,
      signal: new AbortController().signal,
      emit: (event) => events.push(event),
      retryDelayMs: 0,
    });

    const [update] = operations(events);
    if (update?.type !== "slide.update") throw new Error("expected slide.update");
    const blocks = update.patch.columns?.[0].blocks ?? [];
    expect(blocks.map((block) => block.type)).toEqual([BlockType.Bullets, BlockType.Chart]);
    expect(blocks[0].type === BlockType.Bullets && blocks[0].items[0].text).toBe("Revenue grew in every single quarter");
    expect(blocks[1]).toMatchObject({ chartType: "bar", title: "Illustrative numbers", categories: chart.categories, series: chart.series });
  });

  test("explains a change that wasn't needed in one plain sentence", async () => {
    const { operations: ops, reply } = await chat("Make slide 2 more concise");

    expect(ops).toEqual([]);
    expect(reply).toBe("That slide is already as concise as I can make it, so I left it unchanged.");
  });

  test("moves a slide and changes a layout", async () => {
    expect((await chat("Move slide 1 to the end")).operations).toEqual([
      { type: "slide.move", slideId: "slide_aaa", afterSlideId: "slide_ccc" },
    ]);
    expect((await chat("Change slide 2 to two columns")).operations[0]).toMatchObject({
      type: "slide.changeLayout",
      slideId: "slide_bbb",
      layout: "two-column",
    });
  });

  test("is honest about what it can't do", async () => {
    const unknown = await chat("What will the weather be tomorrow?");
    expect(unknown.operations).toEqual([]);
    expect(unknown.reply).toContain("mock AI (AI_MODE=mock)");

    const missing = await chat("Delete slide 9");
    expect(missing.operations).toEqual([]);
    expect(missing.reply).toBe("There is no slide 9; this deck has 3 slides.");
  });
});

describe("mock streaming", () => {
  test("waits before the first chunk, like a real model, and stops when aborted", async () => {
    vi.stubEnv("AI_MOCK_LATENCY_MS", "60");
    const request = { messages: [{ role: "user" as const, content: "hi" }], toolNames: [], toolChoice: "auto" as const, reasoning: "off" as const };

    const started = Date.now();
    const reader = mockResponseBody(request, new AbortController().signal).getReader();
    await reader.read();
    expect(Date.now() - started).toBeGreaterThanOrEqual(55);

    const controller = new AbortController();
    const aborted = mockResponseBody(request, controller.signal).getReader();
    const pending = aborted.read();
    controller.abort(new Error("Stopped by the user"));
    await expect(pending).rejects.toThrow("Stopped by the user");
  });
});
