import "server-only";
import type { ChatMessage } from "../providers/client";
import { type SarvamStreamPart, sarvamSseEvents } from "./sarvam-sse";

/*
 * The mock AI (`AI_MODE=mock`): a stand-in for Sarvam during local development, so the app can be
 * used and tested without an API key. It sits where the HTTP call would be: it reads the same
 * request the real model gets (messages, tools, forced tool) and answers in Sarvam's streaming
 * wire format. The agents, validation, tool loop and streaming all run for real.
 *
 * It is deliberately simple and deterministic. It understands the app's three kinds of request:
 * drafting an outline, writing one slide, and a few common chat edits. For anything else it
 * says what it can do, instead of pretending.
 */

export type MockRequest = {
  messages: ChatMessage[];
  toolNames: string[];
  toolChoice: "auto" | { name: string };
  reasoning: "low" | "off";
};

/** What the mock model answers: the parts of one streamed completion. */
export function mockCompletion(request: MockRequest): SarvamStreamPart[] {
  const forced = request.toolChoice === "auto" ? null : request.toolChoice.name;
  if (forced === "create_outline") return toolCall(forced, mockOutline(request.messages));
  if (forced === "create_slide") return toolCall(forced, mockSlide(request.messages));
  if (forced === "submit_quality_review") return toolCall(forced, mockReview());
  if (forced !== null) return reply(`The mock AI can't call ${forced}.`);
  return mockChat(request);
}

/**
 * The evaluation judge's answer (Phase 2, M4): the same middling scores every time, so mock-mode evaluation runs prove
 * the pipeline works without pretending to measure quality.
 */
function mockReview() {
  const score = { score: 4, reason: "Mock review: the mock model doesn't judge quality." };
  return { J1: score, J2: score, J3: score, J4: score, J5: score, J6: score, J7: score };
}

/** Streams the SSE events with a first-token delay and a short gap between events, like the real API. */
export function mockResponseBody(request: MockRequest, signal: AbortSignal): ReadableStream<Uint8Array> {
  const events = sarvamSseEvents(mockCompletion(request));
  const latency = mockLatencyMs();
  const gap = Math.round(latency / 20);
  const encoder = new TextEncoder();
  let index = 0;

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        await wait(index === 0 ? latency : gap, signal);
      } catch {
        controller.error(signal.reason);
        return;
      }
      if (index < events.length) controller.enqueue(encoder.encode(events[index++]));
      if (index >= events.length) controller.close();
    },
  });
}

/** AI_MOCK_LATENCY_MS: delay before the first chunk (default 600 ms; tests use 0). */
function mockLatencyMs(): number {
  const value = Number(process.env.AI_MOCK_LATENCY_MS ?? "600");
  return Number.isFinite(value) && value >= 0 ? Math.min(value, 10_000) : 600;
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    if (ms === 0) return resolve();
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

// ---------------------------------------------------------------------------
// Response shapes
// ---------------------------------------------------------------------------

let callCounter = 0;

function toolCall(name: string, args: unknown, reasoning?: string): SarvamStreamPart[] {
  callCounter += 1;
  return [
    ...(reasoning ? [{ reasoning }] : []),
    { toolCall: { id: `call_mock_${callCounter}`, name, arguments: JSON.stringify(args) } },
    { finish: "tool_calls" },
  ];
}

function toolCalls(calls: { name: string; args: unknown }[], reasoning?: string): SarvamStreamPart[] {
  return [
    ...(reasoning ? [{ reasoning }] : []),
    ...calls.map(({ name, args }) => {
      callCounter += 1;
      return { toolCall: { id: `call_mock_${callCounter}`, name, arguments: JSON.stringify(args) } };
    }),
    { finish: "tool_calls" },
  ];
}

/** A text reply, streamed word by word. */
function reply(text: string): SarvamStreamPart[] {
  const words = text.match(/\S+\s*/g) ?? [text];
  return [...words.map((word) => ({ content: word })), { finish: "stop" }];
}

function textOf(message: ChatMessage | undefined): string {
  return message && "content" in message && typeof message.content === "string" ? message.content : "";
}

function lastUserText(messages: ChatMessage[]): string {
  return textOf(messages.findLast((message) => message.role === "user"));
}

function systemText(messages: ChatMessage[]): string {
  return textOf(messages.find((message) => message.role === "system"));
}

// ---------------------------------------------------------------------------
// create_outline
// ---------------------------------------------------------------------------

type OutlineTemplate = { title: string; layout: string; visual: string; keyPoints: string[] };

const OUTLINE_TEMPLATES: OutlineTemplate[] = [
  { title: "Where we are today", layout: "content", visual: "image", keyPoints: ["Current state in one line", "What is working well", "What needs attention"] },
  { title: "Key numbers", layout: "content", visual: "chart", keyPoints: ["Trend over the last four quarters", "The biggest driver", "Where we want to be"] },
  { title: "Options compared", layout: "comparison", visual: "none", keyPoints: ["Option A: faster to start", "Option A: lower cost", "Option B: more control", "Option B: scales further"] },
  { title: "Priorities", layout: "two-column", visual: "none", keyPoints: ["First priority and why", "Second priority and why", "What we will not do", "How we measure progress"] },
  { title: "Plan and timeline", layout: "content", visual: "table", keyPoints: ["Milestones by month", "Owners", "Dependencies"] },
  { title: "Risks and mitigations", layout: "two-column", visual: "table", keyPoints: ["Biggest risks", "How we reduce them"] },
  { title: "Results so far", layout: "content", visual: "chart", keyPoints: ["Before and after", "What surprised us"] },
];

const CLOSING: OutlineTemplate = {
  title: "Next steps",
  layout: "content",
  visual: "none",
  keyPoints: ["Decisions we need", "Owners and dates", "When we review progress"],
};

/** The brief as the prompts state it (see features/ai/utils/brief-guidance.ts). */
function briefFrom(system: string) {
  const audience = /^Audience: (.+?)\. Choose/m.exec(system)?.[1] ?? "a general audience";
  return {
    audience: audience === "a general audience" ? null : audience,
    tone: /^Tone: (neutral|formal|friendly|persuasive)/m.exec(system)?.[1] ?? "neutral",
    length: /^Text length: (brief|balanced|detailed)/m.exec(system)?.[1] ?? "balanced",
  };
}

/** Fits a template's key points to the length asked for ("Give other slides 2 to 3 key points"). */
function fitKeyPoints(points: string[], system: string): string[] {
  const [, fewest, most] = /slides (\d+) to (\d+) key points/.exec(system)?.map(Number) ?? [0, 2, 5];
  const extra = ["Evidence and examples", "What it means for us", "Open questions"];
  const fitted = points.slice(0, most);
  for (let index = 0; fitted.length < fewest && index < extra.length; index++) fitted.push(extra[index]);
  return fitted;
}

function mockOutline(messages: ChatMessage[]) {
  const system = systemText(messages);
  const count = Number(/exactly (\d+) slides/.exec(system)?.[1] ?? "6");
  const deckTitle = titleFromPrompt(lastUserText(messages));
  const slides: OutlineTemplate[] = [{ title: deckTitle, layout: "title", visual: "none", keyPoints: [] }];
  for (let index = 0; slides.length < count; index++) {
    const isLast = slides.length === count - 1 && count >= 3;
    const template = isLast ? CLOSING : OUTLINE_TEMPLATES[index % OUTLINE_TEMPLATES.length];
    const round = Math.floor(index / OUTLINE_TEMPLATES.length);
    slides.push({
      ...template,
      title: round > 0 && !isLast ? `${template.title} (part ${round + 1})` : template.title,
      keyPoints: fitKeyPoints(template.keyPoints, system),
    });
  }
  return { deckTitle, slides: slides.slice(0, count) };
}

const SMALL_WORDS = new Set(["a", "an", "and", "as", "at", "by", "for", "in", "of", "on", "or", "the", "to", "vs", "with"]);

/** "our q3 product roadmap for the leadership team: …" → "Our Q3 Product Roadmap for the Leadership Team". */
function titleFromPrompt(prompt: string): string {
  const firstClause = prompt.split(/[:.\n;]/)[0].trim() || "New presentation";
  const words = firstClause.split(/\s+/).slice(0, 9);
  return words
    .map((word, index) =>
      index > 0 && SMALL_WORDS.has(word.toLowerCase()) ? word.toLowerCase() : word[0].toUpperCase() + word.slice(1),
    )
    .join(" ")
    .slice(0, 100);
}

// ---------------------------------------------------------------------------
// create_slide
// ---------------------------------------------------------------------------

function mockSlide(messages: ChatMessage[]) {
  const request = lastUserText(messages); // `Write slide 3: "Title" - key points: a; b (visual: chart)`
  const number = Number(/^Write slide (\d+):/.exec(request)?.[1] ?? "1");
  const title = parseJsonString(/^Write slide \d+: ("(?:[^"\\]|\\.)*")/.exec(request)?.[1]) ?? `Slide ${number}`;
  const visual = /\(visual: (\w+)\)$/.exec(request)?.[1] ?? "none";
  const keyPointsText = /- key points: (.*?)(?: \(visual: \w+\))?$/.exec(request)?.[1] ?? "";
  const keyPoints = keyPointsText.split("; ").map((point) => point.trim()).filter(Boolean);
  const layoutMatch = new RegExp(`^${number}\\. \\[([a-z-]+)\\]`, "m").exec(systemText(messages));
  const layout = layoutMatch?.[1] ?? "content";
  const brief = briefFrom(systemText(messages));
  const notes = `Written by the mock AI (AI_MODE=mock) for ${brief.audience ?? "a general audience"}, ${brief.tone} tone, ${brief.length} text. Any numbers are illustrative.`;

  if (layout === "title" || layout === "section") {
    const subtitle = keyPoints[0] ?? (brief.audience ? `Prepared for ${brief.audience}` : "Prepared with the mock AI");
    return { layout, title, subtitle: subtitle.slice(0, 200), columns: [], notes };
  }

  const points = keyPoints.length > 0 ? keyPoints : [`What ${title.toLowerCase()} means`, "Why it matters", "What we propose"];
  // Brief text keeps the key points as they are. Otherwise fuller sentences, like the real model writes
  // (so "make it concise" has something to shorten), worded in the tone asked for.
  const TONE_ENDINGS: Record<string, string> = {
    neutral: ", with the key facts behind it",
    formal: ", supported by the relevant evidence",
    friendly: ": here is what that means for you",
    persuasive: ": why it matters and what we gain",
  };
  const ending = brief.length === "brief" ? "" : `${TONE_ENDINGS[brief.tone] ?? TONE_ENDINGS.neutral}${brief.length === "detailed" ? ", and the context needed to act on it" : ""}`;
  const sentence = (point: string) => `${point}${ending}`.slice(0, 220);
  const bullets = (items: string[]) => ({ type: "bullets", items: items.length > 0 ? items.map(sentence) : ["To be completed"] });
  const visualBlock = visualFor(visual, title, points);

  if (layout === "comparison") {
    const [left, right] = comparisonColumns(points);
    return {
      layout,
      title,
      columns: [
        { heading: left.heading, blocks: [bullets(left.items)] },
        { heading: right.heading, blocks: visualBlock ? [bullets(right.items), visualBlock] : [bullets(right.items)] },
      ],
      notes,
    };
  }
  if (layout === "two-column") {
    const half = Math.ceil(points.length / 2);
    return {
      layout,
      title,
      columns: visualBlock
        ? [{ blocks: [bullets(points)] }, { blocks: [visualBlock] }]
        : [{ blocks: [bullets(points.slice(0, half))] }, { blocks: [bullets(points.slice(half))] }],
      notes,
    };
  }
  return { layout: "content", title, columns: [{ blocks: visualBlock ? [bullets(points), visualBlock] : [bullets(points)] }], notes };
}

function visualFor(visual: string, title: string, points: string[]) {
  switch (visual) {
    case "chart":
      return {
        type: "chart",
        chartType: "bar",
        title: "Illustrative numbers",
        categories: ["Q1", "Q2", "Q3", "Q4"],
        series: [{ name: title.slice(0, 40), values: [12, 18, 23, 31] }],
      };
    case "table":
      return {
        type: "table",
        header: ["Item", "Owner", "When"],
        rows: points.slice(0, 6).map((point, index) => [point.slice(0, 120), ["Product", "Engineering", "Design"][index % 3], `Month ${index + 1}`]),
      };
    case "image":
      return { type: "image", query: title.toLowerCase().slice(0, 100), alt: `Photo illustrating ${title}`.slice(0, 200) };
    default:
      return null;
  }
}

/** Splits "Heading: point" key points into two headed columns; falls back to Option A / Option B halves. */
function comparisonColumns(points: string[]) {
  const groups = new Map<string, string[]>();
  for (const point of points) {
    const [head, ...rest] = point.split(":");
    if (rest.length === 0) continue;
    const list = groups.get(head.trim()) ?? [];
    list.push(rest.join(":").trim());
    groups.set(head.trim(), list);
  }
  if (groups.size >= 2) {
    const [[leftHeading, leftItems], [rightHeading, rightItems]] = [...groups.entries()];
    return [
      { heading: leftHeading.slice(0, 60), items: leftItems },
      { heading: rightHeading.slice(0, 60), items: rightItems },
    ];
  }
  const half = Math.ceil(points.length / 2);
  return [
    { heading: "Option A", items: points.slice(0, half) },
    { heading: "Option B", items: points.slice(half) },
  ];
}

function parseJsonString(literal: string | undefined): string | null {
  if (!literal) return null;
  try {
    const value: unknown = JSON.parse(literal);
    return typeof value === "string" ? value : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Chat (tool choice "auto")
// ---------------------------------------------------------------------------

/** A block read back from the deck context: text blocks are editable, visuals are kept as model input. */
type MockBlock =
  | { kind: "bullets"; items: string[]; size?: number }
  | { kind: "paragraph"; text: string; size?: number }
  | { kind: "visual"; input: Record<string, unknown> }
  | { kind: "unknown" };
type MockSlide = { id: string; layout: string; title: string; columns: { heading: string | null; blocks: MockBlock[] }[] };

const HELP =
  "I'm the mock AI (AI_MODE=mock), so I only understand a few requests: " +
  '"add a slide about <topic>", "delete slide 2", "move slide 3 to the end", ' +
  '"make slide 2 more concise", "change slide 4 to two columns" and "rename slide 1 to <title>". ' +
  "Switch to AI_MODE=live for the real model.";

function mockChat(request: MockRequest): SarvamStreamPart[] {
  const last = request.messages.at(-1);
  // Round 2+: the tool results are in, so reply with what happened, like the real model does.
  if (last?.role === "tool") return reply(summarizeToolResults(request.messages));

  const system = systemText(request.messages);
  const slides = parseDeckContext(system);
  const selectedId = /\(id=(slide_[a-z0-9]+)\) selected/.exec(system)?.[1] ?? null;
  const text = lastUserText(request.messages).trim();
  const lower = text.toLowerCase();
  const thinking = request.reasoning === "low" ? "Working out which slides this request changes." : undefined;

  const numberMatch = /\bslide (\d+)\b/.exec(lower);
  const target = numberMatch
    ? slides[Number(numberMatch[1]) - 1]
    : slides.find((slide) => slide.id === selectedId) ?? slides.at(-1);
  if (numberMatch && !target) return reply(`There is no slide ${numberMatch[1]}; this deck has ${slides.length} slides.`);

  if (/\b(add|insert|create)\b.*\bslide\b|\bnew slide\b/.test(lower)) {
    const topic = /\babout (.+?)(?: before| after| at the| to the|[.!?]|$)/.exec(text)?.[1]?.trim() ?? "a new topic";
    return toolCall("add_slide", { afterSlideId: anchorFor(lower, slides, selectedId), slide: newSlide(topic) }, thinking);
  }
  if (!target) return reply("This deck has no slides yet. Draft an outline first, or ask me to add a slide.");

  if (/\b(delete|remove)\b/.test(lower)) return toolCall("delete_slide", { slideId: target.id }, thinking);

  const move = /\bmove\b.*?\b(to the end|to the start|to the beginning|after slide (\d+)|before slide (\d+))/.exec(lower);
  if (move) {
    const others = slides.filter((slide) => slide.id !== target.id);
    let afterSlideId: string | null = others.at(-1)?.id ?? null;
    if (move[1].includes("start") || move[1].includes("beginning")) afterSlideId = null;
    if (move[2]) afterSlideId = slides[Number(move[2]) - 1]?.id ?? afterSlideId;
    if (move[3]) {
      const before = slides[Number(move[3]) - 1];
      const beforeIndex = others.findIndex((slide) => slide.id === before?.id);
      afterSlideId = beforeIndex > 0 ? others[beforeIndex - 1].id : null;
    }
    return toolCall("move_slide", { slideId: target.id, afterSlideId }, thinking);
  }

  const layout = /\b(two[- ]columns?|comparison|content|section|title)\b/.exec(lower);
  if (layout && /\b(change|turn|make|switch|convert)\b/.test(lower) && /\b(layout|columns?|comparison|into|to)\b/.test(lower)) {
    const name = layout[1].startsWith("two") ? "two-column" : layout[1];
    if (name !== target.layout) return toolCall("change_layout", { slideId: target.id, layout: name }, thinking);
  }

  const rename = /\b(?:rename|retitle|title)\b.*?\b(?:to|as)\s+"?(.+?)"?$/.exec(text);
  if (rename) return toolCall("update_slide", { slideId: target.id, title: rename[1].slice(0, 120) }, thinking);

  if (/\b(concise|shorter|shorten|tighten|brief|trim)\b/.test(lower)) {
    return toolCalls([{ name: "update_slide", args: concisePatch(target) }], thinking);
  }

  return reply(HELP);
}

function anchorFor(lower: string, slides: MockSlide[], selectedId: string | null): string | null {
  if (/\b(at the (start|beginning)|first slide|as the first)\b/.test(lower)) return null;
  const after = /\bafter slide (\d+)\b/.exec(lower);
  if (after) return slides[Number(after[1]) - 1]?.id ?? slides.at(-1)?.id ?? null;
  const before = /\bbefore slide (\d+)\b/.exec(lower);
  if (before) return slides[Number(before[1]) - 2]?.id ?? null;
  if (/\bbefore the (last slide|conclusion|end|closing)\b/.test(lower)) return slides.at(-2)?.id ?? null;
  return selectedId ?? slides.at(-1)?.id ?? null;
}

function newSlide(topic: string) {
  const clean = topic.replace(/^(a|an|the) /i, "").slice(0, 80);
  const title = clean[0].toUpperCase() + clean.slice(1);
  return {
    layout: "content",
    title,
    columns: [{ blocks: [{ type: "bullets", items: [`Why ${clean} matters`, `Key facts about ${clean}`, "What we propose next"] }] }],
    notes: "Added by the mock AI (AI_MODE=mock).",
  };
}

/** Shortens the title, bullets and paragraphs; tables, charts and images are kept as they are. */
function concisePatch(slide: MockSlide) {
  const shortTitle = slide.title.split(/\s+/).slice(0, 5).join(" ");
  const readable = slide.columns.every((column) => column.blocks.every((block) => block.kind !== "unknown"));
  if (!readable || slide.columns.length === 0) return { slideId: slide.id, title: shortTitle };
  // Keep the first clause, at most 8 words, and never end on a filler word ("…, with the").
  const shorten = (text: string) => {
    const words = text.split(/[,;:—–]/)[0].trim().split(/\s+/).slice(0, 8);
    while (words.length > 1 && SMALL_WORDS.has(words[words.length - 1].toLowerCase())) words.pop();
    return words.join(" ");
  };
  return {
    slideId: slide.id,
    title: shortTitle,
    columns: slide.columns.map((column) => ({
      heading: column.heading,
      blocks: column.blocks.flatMap((block) => {
        if (block.kind === "bullets") return [{ type: "bullets", items: block.items.map(shorten), size: block.size }];
        if (block.kind === "paragraph") return [{ type: "paragraph", text: block.text.split(/(?<=[.!?])\s/)[0], size: block.size }];
        if (block.kind === "visual") return [block.input];
        return [];
      }),
    })),
  };
}

/** Turns the tool results of the last round into a short reply, like the real model's closing message. */
function summarizeToolResults(messages: ChatMessage[]): string {
  const lastCalls = messages.findLastIndex((message) => message.role === "assistant");
  const results = messages.slice(lastCalls + 1).map((message) => textOf(message).replace(/ \(slide_[a-z0-9]+\)/g, ""));
  const done = results.filter((result) => !result.startsWith("Error"));
  const failed = results.filter((result) => result.startsWith("Error")).map(describeFailure);
  if (done.length === 0) return failed.join(" ");
  return failed.length === 0 ? done.join(" ") : `${done.join(" ")} ${failed.join(" ")}`;
}

/** Tool errors are written for the model; users get one plain sentence. */
function describeFailure(result: string): string {
  const message = result.replace(/^Error: /, "");
  if (message.startsWith("Nothing was changed")) return "That slide is already as concise as I can make it, so I left it unchanged.";
  const firstSentence = message.split(/(?<=\.)\s/)[0];
  return `I couldn't make that change: ${firstSentence}`;
}

/** Reads the deck from the same text context the real model gets (`features/ai/utils/deck-context.ts`). */
function parseDeckContext(system: string): MockSlide[] {
  const slides: MockSlide[] = [];
  for (const line of system.split("\n")) {
    const header = /^\d+\. id=(slide_[a-z0-9]+) layout=([a-z-]+)/.exec(line);
    if (header) {
      slides.push({ id: header[1], layout: header[2], title: "", columns: [] });
      continue;
    }
    const slide = slides.at(-1);
    if (!slide) continue;
    const title = /^ {3}title: (".*")$/.exec(line);
    if (title) slide.title = parseJsonString(title[1]) ?? "";
    const column = /^ {3}column \d+(?: heading=(".*?"))?:$/.exec(line);
    if (column) slide.columns.push({ heading: parseJsonString(column[1]) ?? null, blocks: [] });
    const block = /^ {5}- (?:\[height (\d+(?:\.\d+)?)%\] )?(\w+)[ :](.*)$/.exec(line);
    if (block && slide.columns.length > 0) {
      const size = block[1] ? Number(block[1]) : undefined;
      const strings = [...block[3].matchAll(/"(?:[^"\\]|\\.)*"/g)].map((match) => parseJsonString(match[0]) ?? "");
      const current = slide.columns[slide.columns.length - 1];
      if (block[2] === "bullets") current.blocks.push({ kind: "bullets", items: strings.filter(Boolean), size });
      else if (block[2] === "paragraph") current.blocks.push({ kind: "paragraph", text: strings[0] ?? "", size });
      else current.blocks.push(parseVisual(block[2], block[3], strings, size));
    }
  }
  return slides;
}

/** Rebuilds a table, chart or image block from its context line, in the model's input format. */
function parseVisual(kind: string, rest: string, strings: string[], size: number | undefined): MockBlock {
  const withSize = (input: Record<string, unknown>): MockBlock => ({ kind: "visual", input: size === undefined ? input : { ...input, size } });
  try {
    if (kind === "image") return withSize({ type: "image", query: strings[0], alt: strings[1] });
    if (kind === "table") {
      const match = /header=(\[.*?\]) rows=(\[.*\])$/.exec(rest);
      if (match) return withSize({ type: "table", header: JSON.parse(match[1]), rows: JSON.parse(match[2]) });
    }
    if (kind === "chart") {
      // `chart bar title="…": categories=[…] series: "name"=[…] "name"=[…]`
      const chartType = /^(\S+?)(?: title=|:)/.exec(rest.trim())?.[1];
      const title = /^\S+ title=("(?:[^"\\]|\\.)*"):/.exec(rest.trim())?.[1];
      const categories = /categories=(\[.*?\]) series:/.exec(rest)?.[1];
      const seriesText = rest.slice(rest.indexOf(" series:") + 8);
      const series = [...seriesText.matchAll(/("(?:[^"\\]|\\.)*")=(\[[^\]]*\])/g)].map((match) => ({
        name: parseJsonString(match[1]) ?? "",
        values: JSON.parse(match[2]),
      }));
      if (chartType && categories && series.length > 0) {
        return withSize({ type: "chart", chartType, title: title ? parseJsonString(title) : null, categories: JSON.parse(categories), series });
      }
    }
  } catch {
    // Unreadable line: fall through, so the slide is only given a shorter title.
  }
  return { kind: "unknown" };
}
