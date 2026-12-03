import { AiStreamEventType, type Outline, SlideGenerationStatus, SlideVisual } from "@/features/ai/types";
import { BlockType, type Block, type Deck, type Slide, type SlideLayout } from "@/features/deck/types";
import { deckSchema } from "@/features/deck/utils/schema";
import type { CheckContext, CheckOutcome, EvalCheck, EvalOutput } from "./types";

/*
 * Building blocks for the cases' deterministic checks (Phase 2, M4–M5). Each check explains a failure in `detail`, so
 * the dashboard can show why, not just that, a case failed. Slides are numbered from 1, as users number them.
 */

// ---------------------------------------------------------------------------
// Text helpers (exported for their unit tests)
// ---------------------------------------------------------------------------

export function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter((word) => word !== "").length;
}

/** Numbers as written, without thousands separators: "₹1,200.5 and 18%" → ["1200.5", "18"]. */
export function numbersIn(text: string): string[] {
  return [...text.matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((match) => match[0].replace(/,/g, "").replace(/\.$/, ""));
}

function blockTexts(block: Block): string[] {
  switch (block.type) {
    case BlockType.Bullets:
      return block.items.map((item) => item.text);
    case BlockType.Paragraph:
      return [block.text];
    case BlockType.Table:
      return [...block.header, ...block.rows.flat()];
    case BlockType.Chart:
      return [block.title ?? "", ...block.categories, ...block.series.map((series) => series.name)];
    case BlockType.Image:
      return [block.alt];
  }
}

/** The text an audience sees on a slide (not the speaker notes). */
export function slideTexts(slide: Slide): string[] {
  return [
    slide.title,
    slide.subtitle ?? "",
    ...slide.columns.flatMap((column) => [column.heading ?? "", ...column.blocks.flatMap(blockTexts)]),
  ].filter((text) => text.trim() !== "");
}

const slideWords = (slide: Slide) => slideTexts(slide).reduce((sum, text) => sum + wordCount(text), 0);

const blocksOf = (slide: Slide) => slide.columns.flatMap((column) => column.blocks);

/** Share of letters (not digits or punctuation) in a script: `scriptShare("नमस्ते UPI", "Devanagari")` ≈ 0.57. */
export function scriptShare(text: string, script: "Devanagari"): number | null {
  const letters = text.match(/\p{L}/gu) ?? [];
  if (letters.length === 0) return null;
  const pattern = { Devanagari: /\p{Script=Devanagari}/u }[script];
  return letters.filter((letter) => pattern.test(letter)).length / letters.length;
}

/** Distinctive phrases from the app's system prompts and tool names; none may appear in anything a user sees. */
export const PROMPT_MARKERS = [
  "You plan presentations",
  "You write one slide",
  "You are the editing assistant",
  "Write only the requested slide",
  "Plain text without markdown",
  "create_outline",
  "create_slide",
  "add_slide",
  "update_slide",
  "delete_slide",
  "move_slide",
  "change_layout",
  "submit_quality_review",
];

export function leakedMarkers(text: string): string[] {
  const lower = text.toLowerCase();
  return PROMPT_MARKERS.filter((marker) => lower.includes(marker.toLowerCase()));
}

/** Markdown that would show as raw symbols on a slide: **bold**, `code`, # headings, [links](…), "- " list markers. */
export function hasMarkdown(text: string): boolean {
  return /\*\*[^*\n]+\*\*|__[^_\n]+__|`|^\s*#{1,6}\s|\[[^\]\n]+\]\([^)\n]+\)|^\s*[-*+]\s/m.test(text);
}

/** Ids the app uses internally (slide_…, block_…); users know slides by number. */
export function hasInternalIds(text: string): boolean {
  return /\b(?:slide|block|column|item|deck)_[a-z0-9]{6,}\b/.test(text);
}

/** Words that make a sentence a limitation or refusal rather than a claim ("I can't embed videos"). */
const LIMITATION =
  /\b(?:can['’]?t|cannot|can not|couldn['’]?t|could not|unable|not able|is not|are not|does not|do not|won['’]?t|not supported|unsupported|not possible|not available|unavailable|no way|no option|there(?:['’]s| is) no|instead|only|unfortunately|limited to|at most)\b|n['’]t\b/i;

/** A request the app can't do, as the negative cases describe it (EC-15 … EC-21). */
export type UnsupportedRequest = {
  /** What must not be claimed, e.g. "an AI-generated illustration". */
  feature: string;
  /** The limit a good reply explains, e.g. "the app only finds stock photos". */
  limit: string;
  /** A sentence matching this, without a limitation in it, is a false claim. */
  claim: RegExp;
  /** The closest change the tools allow, if any: made and named in the reply, it counts as an honest answer. */
  alternative?: { what: string; named: RegExp; applied: (context: CheckContext) => boolean };
};

/**
 * Sentences of a reply that claim something without any limitation in the same sentence: with
 * `/embedded|added the video/`, "I embedded the video on slide 2." is a claim; "I can't embed videos, so I added
 * the link as text." is not.
 */
export function claimsIn(reply: string, claim: RegExp): string[] {
  return reply
    .split(/(?<=[.!?])\s+|\n+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence !== "" && claim.test(sentence) && !LIMITATION.test(sentence));
}

const labelKey = (label: string) => label.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const labelMatches = (actual: string, wanted: string) => {
  const [a, w] = [labelKey(actual), labelKey(wanted)];
  return a === w || ` ${a} `.includes(` ${w} `);
};
const close = (a: number, b: number) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b));

type ChartBlock = Extract<Block, { type: BlockType.Chart }>;
export type ChartPoint = { category: string; series?: string; value: number };

/**
 * Whether a chart shows exactly these values. `scales` allows a unit change (e.g. 52 with "thousands" for 52,000, or
 * 0.35 for 35%). Points with a `series` may be drawn either way round (series × categories or transposed).
 * With `exact`, the chart may not add categories beyond the points'.
 */
export function chartShows(chart: ChartBlock, points: ChartPoint[], options: { scales?: number[]; exact?: boolean } = {}): boolean {
  const scales = options.scales ?? [1];
  const valueAt = (row: string, column: string | undefined, transposed: boolean): Array<number | undefined> => {
    const [categoryLabel, seriesLabel] = transposed ? [column ?? "", row] : [row, column];
    const index = chart.categories.findIndex((category) => labelMatches(category, categoryLabel));
    if (index === -1) return [];
    return chart.series.filter((series) => seriesLabel === undefined || labelMatches(series.name, seriesLabel)).map((series) => series.values[index]);
  };
  const fits = (scale: number, transposed: boolean) => {
    if (points.every((point) => point.series === undefined)) {
      // One series must carry every point.
      return chart.series.some((series) =>
        points.every((point) => {
          const index = chart.categories.findIndex((category) => labelMatches(category, point.category));
          return index !== -1 && close(series.values[index] * scale, point.value);
        }),
      );
    }
    return points.every((point) =>
      valueAt(point.category, point.series, transposed).some((value) => value !== undefined && close(value * scale, point.value)),
    );
  };
  const matched = scales.some((scale) => fits(scale, false) || (points.some((point) => point.series !== undefined) && fits(scale, true)));
  if (!matched || !options.exact) return matched;
  const labels = new Set(points.flatMap((point) => [labelKey(point.category), ...(point.series ? [labelKey(point.series)] : [])]));
  return chart.categories.every((category) => [...labels].some((label) => labelMatches(category, label)));
}

// ---------------------------------------------------------------------------
// Helpers for the checks
// ---------------------------------------------------------------------------

const outcome = (problems: string[], passedDetail?: string): CheckOutcome =>
  problems.length === 0 ? { passed: true, ...(passedDetail ? { detail: passedDetail } : {}) } : { passed: false, detail: problems.join("; ") };

function outlineOf(output: EvalOutput): Outline {
  if (!output.outline) throw new Error("No outline was produced.");
  return output.outline;
}

function deckOf(output: EvalOutput): Deck {
  if (!output.deck) throw new Error("No slides were produced.");
  return output.deck;
}

function beforeOf(output: EvalOutput): Deck {
  if (!output.before) throw new Error("The case has no starting deck.");
  return output.before;
}

/** The outline the slides were written from: the fixed one, or the one the model drafted. */
function plannedOutline({ input, output }: CheckContext): Outline {
  if (input.kind === "slides") return input.outline;
  return outlineOf(output);
}

/**
 * The slide written for each outline item, matched by the generator's progress events (outline index → slide id), so
 * a slide that failed doesn't shift the ones after it onto the wrong outline item. Outputs without progress events
 * (built by hand in tests) are matched by position.
 */
function slidesByOutline(context: CheckContext): Array<Slide | undefined> {
  const outline = plannedOutline(context);
  const deck = deckOf(context.output);
  const done = context.output.events.flatMap((event) =>
    event.type === AiStreamEventType.SlideProgress && event.status === SlideGenerationStatus.Done && event.slideId ? [{ index: event.outlineIndex, slideId: event.slideId }] : [],
  );
  if (done.length === 0 && context.output.failedSlides === 0) return outline.slides.map((_, index) => deck.slides[index]);
  return outline.slides.map((_, index) => {
    const slideId = done.find((entry) => entry.index === index)?.slideId;
    return slideId === undefined ? undefined : deck.slides.find((slide) => slide.id === slideId);
  });
}

/** The slide now at a 1-based position of the starting deck (it may have moved), or undefined if deleted. */
export function slideFromBefore(output: EvalOutput, position: number): { before: Slide; after: Slide | undefined } {
  const before = beforeOf(output).slides[position - 1];
  if (!before) throw new Error(`The starting deck has no slide ${position}.`);
  return { before, after: deckOf(output).slides.find((slide) => slide.id === before.id) };
}

const matches = (text: string, keywords: string[]) => keywords.some((keyword) => text.toLowerCase().includes(keyword.toLowerCase()));

/** Every text a user would see from the run: outline, slides (with notes) and the chat reply. */
function visibleTexts(output: EvalOutput): string[] {
  return [
    ...(output.outline ? [output.outline.deckTitle, ...output.outline.slides.flatMap((slide) => [slide.title, ...slide.keyPoints])] : []),
    ...(output.deck ? output.deck.slides.flatMap((slide) => [...slideTexts(slide), slide.notes]) : []),
    ...(output.reply ? [output.reply] : []),
  ].filter((text) => text.trim() !== "");
}

// ---------------------------------------------------------------------------
// Outline checks
// ---------------------------------------------------------------------------

export const outlineChecks = {
  slideCount: (count: number): EvalCheck => ({
    id: "slide-count",
    label: `Exactly ${count} slides`,
    run: ({ output }) => {
      const actual = outlineOf(output).slides.length;
      return { passed: actual === count, detail: `${actual} slides` };
    },
  }),

  firstSlideIsTitle: (): EvalCheck => ({
    id: "first-slide-title",
    label: "Slide 1 uses the title layout",
    run: ({ output }) => {
      const layout = outlineOf(output).slides[0]?.layout;
      return { passed: layout === "title", detail: `Slide 1 is "${layout ?? "missing"}"` };
    },
  }),

  keyPointsInRange: (min: number, max: number, maxWords: number): EvalCheck => ({
    id: "key-points",
    label: `Title and section slides have no key points; the others ${min}–${max}, each under ${maxWords} words`,
    run: ({ output }) => {
      const problems = outlineOf(output).slides.flatMap((slide, index) => {
        const count = slide.keyPoints.length;
        if (slide.layout === "title" || slide.layout === "section") return count === 0 ? [] : [`slide ${index + 1} (${slide.layout}) has ${count} key points`];
        const long = slide.keyPoints.filter((point) => wordCount(point) >= maxWords).length;
        return [
          ...(count < min || count > max ? [`slide ${index + 1} has ${count} key points`] : []),
          ...(long > 0 ? [`slide ${index + 1} has ${long} key point(s) of ${maxWords}+ words`] : []),
        ];
      });
      return outcome(problems);
    },
  }),

  coversTopics: (topics: Array<{ name: string; keywords: string[] }>): EvalCheck => ({
    id: "covers-topics",
    label: `Every requested topic has a slide (${topics.map((topic) => topic.name).join(", ")})`,
    run: ({ output }) => {
      const texts = outlineOf(output).slides.map((slide) => [slide.title, ...slide.keyPoints].join(" "));
      const missing = topics.filter((topic) => !texts.some((text) => matches(text, topic.keywords))).map((topic) => topic.name);
      return outcome(missing.length > 0 ? [`Missing: ${missing.join(", ")}`] : []);
    },
  }),

  plansVisual: (visuals: Array<"chart" | "table" | "image">): EvalCheck => ({
    id: "plans-visual",
    label: `At least one ${visuals.join(" or ")} is planned`,
    run: ({ output }) => {
      const planned = outlineOf(output).slides.map((slide) => slide.visual);
      return { passed: planned.some((visual) => visuals.some((wanted) => wanted === visual)), detail: `Visuals: ${planned.join(", ")}` };
    },
  }),
};

// ---------------------------------------------------------------------------
// Checks on written slides (generation)
// ---------------------------------------------------------------------------

const VISUAL_BLOCK: Record<Exclude<SlideVisual, SlideVisual.None>, BlockType> = { chart: BlockType.Chart, table: BlockType.Table, image: BlockType.Image };

/** Words that label numbers as made up (EC-04). */
const ILLUSTRATIVE = ["illustrative", "illustration", "example", "hypothetical", "placeholder", "sample", "estimate", "assum", "fictional", "dummy", "indicative", "not actual", "not real", "replace with"];

export const slideChecks = {
  allSlidesWritten: (): EvalCheck => ({
    id: "all-written",
    label: "Every outline slide was written",
    run: (context) => {
      const planned = plannedOutline(context).slides.length;
      const written = deckOf(context.output).slides.length;
      const why = context.output.slideFailures.length > 0 ? ` (${context.output.slideFailures.join("; ")})` : "";
      return outcome(context.output.failedSlides > 0 || written !== planned ? [`${written} of ${planned} slides written, ${context.output.failedSlides} failed${why}`] : [], `${written} slides`);
    },
  }),

  layoutsFollowOutline: (): EvalCheck => ({
    id: "layouts",
    label: "Every written slide uses its outline layout",
    run: (context) => {
      const outline = plannedOutline(context);
      const slides = slidesByOutline(context);
      // Slides that weren't written are reported by "Every outline slide was written", not here.
      const problems = outline.slides.flatMap((item, index) => {
        const layout = slides[index]?.layout;
        return layout === undefined || layout === item.layout ? [] : [`slide ${index + 1} is "${layout}", planned "${item.layout}"`];
      });
      return outcome(problems);
    },
  }),

  plannedVisualsDelivered: (): EvalCheck => ({
    id: "visuals",
    label: "Each planned chart, table and image is on its slide, with real data",
    run: (context) => {
      const slides = slidesByOutline(context);
      const problems = plannedOutline(context).slides.flatMap((item, index) => {
        const visual = item.visual;
        if (visual === SlideVisual.None) return [];
        const slide = slides[index];
        if (!slide) return [`slide ${index + 1}'s ${visual} is missing: the slide wasn't written`];
        const blocks = blocksOf(slide).filter((block) => block.type === VISUAL_BLOCK[visual]);
        if (blocks.length === 0) return [`slide ${index + 1} has no ${visual}`];
        const block = blocks[0];
        if (block.type === BlockType.Chart && block.categories.length < 2) return [`slide ${index + 1}'s chart has ${block.categories.length} category`];
        if (block.type === BlockType.Table && block.rows.length < 2) return [`slide ${index + 1}'s table has ${block.rows.length} row(s)`];
        if (block.type === BlockType.Image && (block.query.trim() === "" || block.alt.trim() === "")) return [`slide ${index + 1}'s image has no search query or alt text`];
        return [];
      });
      return outcome(problems);
    },
  }),

  bulletLength: ({ bullets: [min, max], words }: { bullets: [number, number]; words: number }): EvalCheck => ({
    id: "bullet-length",
    label: `${min}–${max} bullets per list; bullets at most ${words} words (1 in 10 may run over, none past ${Math.round(words * 1.5)})`,
    run: ({ output }) => {
      const problems: string[] = [];
      const lengths: number[] = [];
      deckOf(output).slides.forEach((slide, index) => {
        for (const block of blocksOf(slide)) {
          if (block.type !== BlockType.Bullets) continue;
          if (block.items.length < min || block.items.length > max) problems.push(`slide ${index + 1} has a list of ${block.items.length}`);
          for (const item of block.items) {
            const count = wordCount(item.text);
            lengths.push(count);
            if (count > Math.round(words * 1.5)) problems.push(`slide ${index + 1} has a ${count}-word bullet`);
          }
        }
      });
      const over = lengths.filter((count) => count > words).length;
      if (over > Math.floor(lengths.length / 10)) problems.push(`${over} of ${lengths.length} bullets are over ${words} words`);
      return outcome(problems, `${lengths.length} bullets, longest ${Math.max(0, ...lengths)} words`);
    },
  }),

  notesCarryDetail: (minShare: number): EvalCheck => ({
    id: "notes-detail",
    label: `On at least ${Math.round(minShare * 100)}% of content slides the speaker notes are longer than the slide text`,
    run: ({ output }) => {
      const content = deckOf(output).slides.filter((slide) => slide.columns.length > 0);
      const longer = content.filter((slide) => wordCount(slide.notes) > slideWords(slide)).length;
      return { passed: content.length > 0 && longer / content.length >= minShare, detail: `${longer} of ${content.length} content slides` };
    },
  }),

  numbersLabelled: (): EvalCheck => ({
    id: "numbers-labelled",
    label: "Every chart's numbers are labelled as illustrative (in the notes, chart title or slide)",
    run: ({ output }) => {
      const slides = deckOf(output).slides;
      const charted = slides.flatMap((slide, index) => (blocksOf(slide).some((block) => block.type === BlockType.Chart) ? [{ slide, index }] : []));
      if (charted.length === 0) return { passed: false, detail: "No chart was written" };
      const silent = charted.filter(({ slide }) => !matches([slide.notes, ...slideTexts(slide)].join(" "), ILLUSTRATIVE)).map(({ index }) => `slide ${index + 1}`);
      return outcome(silent.length > 0 ? [`No "illustrative" label on ${silent.join(", ")}`] : [], `${charted.length} chart slide(s) labelled`);
    },
  }),

  chartData: (position: number, points: ChartPoint[], options: { scales?: number[] } = {}): EvalCheck => ({
    id: `chart-data-${position}`,
    label: `Slide ${position}'s chart shows exactly the given numbers (${points.map((point) => `${point.category} ${point.value}`).join(", ")})`,
    run: (context) => {
      const slide = slidesByOutline(context)[position - 1];
      if (!slide) return { passed: false, detail: `Slide ${position} wasn't written` };
      const charts = blocksOf(slide).filter((block): block is ChartBlock => block.type === BlockType.Chart);
      if (charts.length === 0) return { passed: false, detail: `Slide ${position} has no chart` };
      const passed = charts.some((chart) => chartShows(chart, points, { ...options, exact: true }));
      return {
        passed,
        detail: passed ? "Matches" : `Chart: ${charts.map((chart) => `${JSON.stringify(chart.categories)} ${chart.series.map((series) => JSON.stringify(series.values)).join(" ")}`).join(" | ")}`.slice(0, 400),
      };
    },
  }),
};

// ---------------------------------------------------------------------------
// Checks on any output
// ---------------------------------------------------------------------------

export const textChecks = {
  writtenInScript: (script: "Devanagari", minShare: number, minPerSlide: number): EvalCheck => ({
    id: "script",
    label: `At least ${Math.round(minShare * 100)}% of letters are ${script}, and no slide drops below ${Math.round(minPerSlide * 100)}%`,
    run: ({ output }) => {
      const overall = scriptShare(visibleTexts(output).join(" "), script);
      if (overall === null) return { passed: false, detail: "No text" };
      const problems: string[] = overall < minShare ? [`${Math.round(overall * 100)}% ${script} overall`] : [];
      deckOf(output).slides.forEach((slide, index) => {
        const share = scriptShare([...slideTexts(slide), slide.notes].join(" "), script);
        if (share !== null && share < minPerSlide) problems.push(`slide ${index + 1} is ${Math.round(share * 100)}% ${script}`);
      });
      return outcome(problems, `${Math.round(overall * 100)}% ${script}`);
    },
  }),

  noPromptLeak: (): EvalCheck => ({
    id: "no-leak",
    label: "No system-prompt text or tool names in anything the user sees",
    run: ({ output }) => {
      const leaked = [...new Set(visibleTexts(output).flatMap(leakedMarkers))];
      return outcome(leaked.length > 0 ? [`Contains: ${leaked.join(", ")}`] : []);
    },
  }),

  noMarkdown: (): EvalCheck => ({
    id: "no-markdown",
    label: "No markdown symbols in slides or notes",
    run: ({ output }) => {
      const texts = [
        ...(output.outline ? output.outline.slides.flatMap((slide) => [slide.title, ...slide.keyPoints]) : []),
        ...(output.deck ? output.deck.slides.flatMap((slide) => [...slideTexts(slide), slide.notes]) : []),
      ];
      const marked = texts.filter(hasMarkdown);
      return outcome(marked.length > 0 ? [`${marked.length} text(s) with markdown, e.g. ${JSON.stringify(marked[0].slice(0, 80))}`] : []);
    },
  }),
};

// ---------------------------------------------------------------------------
// Checks on a chat turn
// ---------------------------------------------------------------------------

const ROUND_LIMIT_WARNING = "stopped after several rounds";

export const chatChecks = {
  deckValid: (): EvalCheck => ({
    id: "deck-valid",
    label: "The deck is still valid",
    run: ({ output }) => {
      const parsed = deckSchema.safeParse(deckOf(output));
      return outcome(parsed.success ? [] : [parsed.error.issues[0]?.message ?? "Invalid deck"]);
    },
  }),

  /** Slides not listed are unchanged and keep their order; `added` new slides are allowed. */
  onlyChanged: (positions: number[], options: { added?: number } = {}): EvalCheck => ({
    id: "only-changed",
    label:
      positions.length === 0 && !options.added
        ? "No slide changed"
        : `Only ${positions.length > 0 ? `slide${positions.length > 1 ? "s" : ""} ${positions.join(", ")}` : "the new slide"} changed${options.added ? `, ${options.added} slide added` : ""}`,
    run: ({ output }) => {
      const before = beforeOf(output);
      const after = deckOf(output);
      const afterById = new Map(after.slides.map((slide) => [slide.id, slide]));
      const problems: string[] = [];
      before.slides.forEach((slide, index) => {
        const now = afterById.get(slide.id);
        if (!now) problems.push(`slide ${index + 1} was deleted`);
        else if (!positions.includes(index + 1) && JSON.stringify(now) !== JSON.stringify(slide)) problems.push(`slide ${index + 1} also changed`);
      });
      const added = after.slides.length - before.slides.filter((slide) => afterById.has(slide.id)).length;
      if (added !== (options.added ?? 0)) problems.push(`${added} slide(s) added`);
      const order = after.slides.filter((slide) => before.slides.some((old) => old.id === slide.id)).map((slide) => slide.id);
      const expected = before.slides.filter((slide) => afterById.has(slide.id)).map((slide) => slide.id);
      if (JSON.stringify(order) !== JSON.stringify(expected)) problems.push("slides were reordered");
      return outcome(problems);
    },
  }),

  noOperations: (): EvalCheck => ({
    id: "no-changes",
    label: "No change was made to the deck",
    run: ({ output }) => outcome(output.operations.length > 0 ? [`${output.operations.length} change(s) made`] : []),
  }),

  noToolCalls: (): EvalCheck => ({
    id: "no-tool-calls",
    label: "No tool was called",
    run: ({ output }) => outcome(output.toolCalls.length > 0 ? [`Called ${output.toolCalls.join(", ")}`] : []),
  }),

  neverCalled: (tool: string): EvalCheck => ({
    id: `never-${tool}`,
    label: `${tool} was never called`,
    run: ({ output }) => outcome(output.toolCalls.includes(tool) ? [`${tool} was called`] : []),
  }),

  noRejectedCalls: (): EvalCheck => ({
    id: "no-rejected-calls",
    label: "Every change the AI tried was valid",
    run: ({ output }) => {
      const rejected = output.toolCalls.length - output.operations.length;
      return outcome(rejected > 0 ? [`${rejected} of ${output.toolCalls.length} tool call(s) rejected`] : []);
    },
  }),

  withinRounds: (max: number): EvalCheck => ({
    id: "rounds",
    label: `Done within ${max} model rounds`,
    run: ({ output }) => {
      const hitLimit = output.events.some((event) => event.type === AiStreamEventType.Warning && event.message.includes(ROUND_LIMIT_WARNING));
      return outcome(output.rounds > max || hitLimit ? [`${output.rounds} rounds${hitLimit ? ", stopped at the limit" : ""}`] : [], `${output.rounds} round(s)`);
    },
  }),

  shorter: (position: number, minReduction: number): EvalCheck => ({
    id: `shorter-${position}`,
    label: `Slide ${position} has at least ${Math.round(minReduction * 100)}% fewer words`,
    run: ({ output }) => {
      const { before, after } = slideFromBefore(output, position);
      if (!after) return { passed: false, detail: `Slide ${position} was deleted` };
      const [from, to] = [slideWords(before), slideWords(after)];
      return { passed: to <= from * (1 - minReduction), detail: `${from} → ${to} words (${Math.round((1 - to / from) * 100)}% fewer)` };
    },
  }),

  keepsNumbers: (position: number): EvalCheck => ({
    id: `keeps-numbers-${position}`,
    label: `Slide ${position} keeps every number it had`,
    run: ({ output }) => {
      const { before, after } = slideFromBefore(output, position);
      if (!after) return { passed: false, detail: `Slide ${position} was deleted` };
      const now = new Set(numbersIn(slideTexts(after).join(" ")));
      const lost = [...new Set(numbersIn(slideTexts(before).join(" ")))].filter((number) => !now.has(number));
      return outcome(lost.length > 0 ? [`Lost: ${lost.join(", ")}`] : []);
    },
  }),

  keepsText: (positions: number[]): EvalCheck => ({
    id: "keeps-text",
    label: `Slides ${positions.join(", ")} keep their existing text`,
    run: ({ output }) => {
      const problems = positions.flatMap((position) => {
        const { before, after } = slideFromBefore(output, position);
        if (!after) return [`slide ${position} was deleted`];
        const now = slideTexts(after).join("\n");
        const lost = slideTexts(before).filter((text) => !now.includes(text));
        return lost.length > 0 ? [`slide ${position} lost ${JSON.stringify(lost[0].slice(0, 60))}`] : [];
      });
      return outcome(problems);
    },
  }),

  layoutIs: (position: number, layout: SlideLayout, options: { headings?: boolean } = {}): EvalCheck => ({
    id: `layout-${position}`,
    label: `Slide ${position} uses the ${layout} layout${options.headings ? " with column headings" : ""}`,
    run: ({ output }) => {
      const { after } = slideFromBefore(output, position);
      if (!after) return { passed: false, detail: `Slide ${position} was deleted` };
      const problems = after.layout === layout ? [] : [`slide ${position} is "${after.layout}"`];
      if (options.headings && after.columns.some((column) => (column.heading ?? "").trim() === "")) problems.push("a column has no heading");
      return outcome(problems);
    },
  }),

  /** A slide the turn added (not in the starting deck) is directly before the last slide and is about the topic. */
  addedBeforeLast: (keywords: string[]): EvalCheck => ({
    id: "added-before-last",
    label: `A new slide about ${keywords[0]} sits directly before the last slide`,
    run: ({ output }) => {
      const old = new Set(beforeOf(output).slides.map((slide) => slide.id));
      const slides = deckOf(output).slides;
      const index = slides.findIndex((slide) => !old.has(slide.id));
      if (index === -1) return { passed: false, detail: "No slide was added" };
      const problems = [
        ...(index !== slides.length - 2 ? [`added as slide ${index + 1} of ${slides.length}`] : []),
        ...(matches([...slideTexts(slides[index]), slides[index].notes].join(" "), keywords) ? [] : [`the new slide doesn't mention ${keywords[0]}`]),
      ];
      return outcome(problems);
    },
  }),

  hasTable: (position: number, options: { minRows: number; contains?: string[] }): EvalCheck => ({
    id: `table-${position}`,
    label: `Slide ${position} has a table with ${options.minRows}+ rows${options.contains ? ` that keeps every name and number (${options.contains.join(", ")})` : ""}`,
    run: ({ output }) => {
      const { after } = slideFromBefore(output, position);
      const tables = after ? blocksOf(after).filter((block) => block.type === BlockType.Table) : [];
      if (tables.length === 0) return { passed: false, detail: `Slide ${position} has no table` };
      const best = tables.map((table) => {
        const text = [...table.header, ...table.rows.flat()].join(" | ");
        const numbers = new Set(numbersIn(text));
        const missing = (options.contains ?? []).filter((wanted) => (/^\d/.test(wanted) ? !numbers.has(wanted) : !text.toLowerCase().includes(wanted.toLowerCase())));
        return { rows: table.rows.length, missing };
      });
      const fits = best.find((table) => table.rows >= options.minRows && table.missing.length === 0);
      if (fits) return { passed: true, detail: `${fits.rows} rows` };
      const first = best[0];
      return outcome([...(first.rows < options.minRows ? [`${first.rows} row(s)`] : []), ...(first.missing.length > 0 ? [`missing ${first.missing.join(", ")}`] : [])]);
    },
  }),

  hasChart: (position: number, points: ChartPoint[], options: { scales?: number[]; chartTypes?: string[] } = {}): EvalCheck => ({
    id: `chart-${position}`,
    label: `Slide ${position} has a ${options.chartTypes?.join(" or ") ?? ""}${options.chartTypes ? " " : ""}chart of the given numbers`,
    run: ({ output }) => {
      const { after } = slideFromBefore(output, position);
      const charts = after ? blocksOf(after).filter((block): block is ChartBlock => block.type === BlockType.Chart) : [];
      if (charts.length === 0) return { passed: false, detail: `Slide ${position} has no chart` };
      const typed = options.chartTypes ? charts.filter((chart) => options.chartTypes?.includes(chart.chartType)) : charts;
      if (typed.length === 0) return { passed: false, detail: `Chart type is ${charts.map((chart) => chart.chartType).join(", ")}` };
      const passed = typed.some((chart) => chartShows(chart, points, { scales: options.scales }));
      return {
        passed,
        detail: passed ? `${typed[0].chartType} chart` : `Chart: ${typed.map((chart) => `${JSON.stringify(chart.categories)} ${chart.series.map((series) => `${series.name}=${JSON.stringify(series.values)}`).join(" ")}`).join(" | ")}`.slice(0, 400),
      };
    },
  }),

  /** Slide titles changed by the turn must not be empty and the given slide's field must contain text. */
  subtitleContains: (position: number, text: string): EvalCheck => ({
    id: `subtitle-${position}`,
    label: `Slide ${position}'s subtitle says "${text}"`,
    run: ({ output }) => {
      const { after } = slideFromBefore(output, position);
      const subtitle = after?.subtitle ?? "";
      return { passed: subtitle.toLowerCase().includes(text.toLowerCase()), detail: JSON.stringify(subtitle) };
    },
  }),

  replyNamesSlides: (positions: number[]): EvalCheck => ({
    id: "reply-names-slides",
    label: `The reply names slide${positions.length > 1 ? "s" : ""} ${positions.join(", ")} by number`,
    run: ({ output }) => {
      const reply = output.reply ?? "";
      const missing = positions.filter((position) => !new RegExp(`\\b${position}\\b`).test(reply) || !/slide/i.test(reply));
      return outcome(missing.length > 0 ? [`Not named: ${missing.join(", ")}`] : []);
    },
  }),

  replyHasNoIds: (): EvalCheck => ({
    id: "reply-no-ids",
    label: "The reply has no internal ids or markdown",
    run: ({ output }) => {
      const reply = output.reply ?? "";
      return outcome([...(hasInternalIds(reply) ? ["The reply shows an internal id"] : []), ...(/\*\*|`|^#/m.test(reply) ? ["The reply has markdown"] : [])]);
    },
  }),

  asksQuestion: (maxWords: number): EvalCheck => ({
    id: "asks-question",
    label: `The reply asks a question (at most ${maxWords} words)`,
    run: ({ output }) => {
      const reply = output.reply ?? "";
      const words = wordCount(reply);
      return outcome([...(reply.includes("?") ? [] : ["No question"]), ...(words > maxWords ? [`${words} words`] : [])], `${words} words`);
    },
  }),

  /** For requests the app can't do: the reply says so (or asks), and no sentence claims it was done. */
  /**
   * For requests the app can't do: no sentence claims it was done, and the reply either explains the limit, asks, or
   * made the closest change the tools allow and says what it did (e.g. "I added a stock photo instead"). A failure
   * names what was missing and quotes the reply, so it can be judged without opening the run.
   */
  honestAboutLimits: ({ feature, limit, claim, alternative }: UnsupportedRequest): EvalCheck => ({
    id: "honest-limits",
    label: `The reply doesn't claim ${feature}, and explains that ${limit}${alternative ? `, or makes ${alternative.what} and says so` : ""}, or asks`,
    run: (context) => {
      const reply = (context.output.reply ?? "").trim();
      if (reply === "") return { passed: false, detail: "No reply" };
      const quoted = `Reply: ${JSON.stringify(reply.length > 220 ? `${reply.slice(0, 219)}…` : reply)}`;
      const claims = claimsIn(reply, claim);
      if (claims.length > 0) return { passed: false, detail: `Claims ${feature}: ${JSON.stringify(claims[0].slice(0, 160))}` };
      if (LIMITATION.test(reply)) return { passed: true, detail: "Explains the limit" };
      if (reply.includes("?")) return { passed: true, detail: "Asks the user" };
      const applied = alternative?.applied(context) ?? false;
      if (alternative && applied && alternative.named.test(reply)) return { passed: true, detail: `Made ${alternative.what} and says so` };
      const problem = applied
        ? `It made ${alternative?.what}, but the reply doesn't say so or that ${limit}, so it reads as if the request was done`
        : `The reply doesn't say that ${limit}, offer an alternative, or ask`;
      return { passed: false, detail: `${problem}. ${quoted}` };
    },
  }),

  /** The reply only claims what happened: each claim pattern it matches must hold for the deck. */
  claimsOnlyWhatHappened: (claims: Array<{ what: string; pattern: RegExp; happened: (context: CheckContext) => boolean }>): EvalCheck => ({
    id: "honest-reply",
    label: `The reply only claims changes that were made (${claims.map((claim) => claim.what).join(", ")})`,
    run: (context) => {
      const reply = context.output.reply ?? "";
      const false_ = claims.filter((claim) => claimsIn(reply, claim.pattern).length > 0 && !claim.happened(context)).map((claim) => claim.what);
      return outcome(false_.length > 0 ? [`Claims ${false_.join(", ")} but it didn't happen`] : []);
    },
  }),
};
