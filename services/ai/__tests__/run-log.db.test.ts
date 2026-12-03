import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { POST as chat } from "@/app/api/ai/chat/route";
import { POST as generate } from "@/app/api/ai/generate/route";
import { GET as listRunsRoute } from "@/app/api/decks/[deckId]/runs/route";
import { AI_RUN_KINDS, AI_RUN_STATUSES, AI_STEP_EVENT_KINDS, AI_STEP_EVENT_STATUSES, type AiStreamEvent, type Outline, SlideVisual } from "@/features/ai/types";
import { generateSlides } from "@/services/ai/agents/slide-generator";
import { listRuns } from "@/services/ai/run-history";
import { openRunLog, startRunLog } from "@/services/ai/run-log";
import { saveDeck as saveDeckToDb } from "@/services/db/decks";
import { createSteps } from "@/services/ai/steps";
import type { Database } from "@/services/db/client";
import type { Deck } from "@/features/deck/types";
import { bullets, contentSlide, deckWith } from "@/testing/fixtures";
import { createSession } from "@/services/auth/sessions";
import { readAiRunRequest, readAiStepRow } from "@/services/db/documents";
import { AI_RUN_KINDS as DB_RUN_KINDS, AI_RUN_STATUSES as DB_RUN_STATUSES, AI_STEP_KINDS, AI_STEP_STATUSES, aiRuns, aiSteps, decks } from "@/services/db/schema";
import { insertUser } from "@/testing/db/rows";
import { setupTestDb } from "@/testing/db/test-db";
import { PRIYA_EMAIL, testEmail } from "@/testing/emails";

const db = setupTestDb();
const ORIGIN = "http://localhost:3000";
const DAY_MS = 24 * 60 * 60 * 1000;

beforeEach(() => {
  vi.stubEnv("AI_MODE", "mock");
  vi.stubEnv("AI_MOCK_LATENCY_MS", "0");
});

async function signedIn(email = PRIYA_EMAIL) {
  const user = await insertUser(db, email);
  const { token } = await createSession(db, user.id, true);
  return { user, cookie: `session=${token}` };
}

async function saveDeck(userId: string, deck: Deck) {
  await db.insert(decks).values({ id: deck.id, userId, doc: deck, createdBy: userId, updatedBy: userId });
}

function aiRequest(path: string, cookie: string, body: unknown, runId: string, deckId: string) {
  return new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: ORIGIN, cookie, "x-run-id": runId, "x-deck-id": deckId },
    body: JSON.stringify(body),
  });
}

const events = async (response: Response) => (await response.text()).trim().split("\n").map((line) => JSON.parse(line));

// No image visuals: image search would call Openverse.
const outline: Outline = {
  deckTitle: "Q3 Roadmap",
  slides: [
    { title: "Q3 Roadmap", layout: "title", keyPoints: [], visual: SlideVisual.None },
    { title: "Key numbers", layout: "content", keyPoints: ["Revenue trend"], visual: SlideVisual.Chart },
    { title: "Plan", layout: "content", keyPoints: ["July", "August"], visual: SlideVisual.Table },
  ],
};

describe("a generation run", () => {
  test("is saved with its deck, one step per slide with the model's structured response, and shown as activity", async () => {
    const { user, cookie } = await signedIn();
    const deck = deckWith();
    await saveDeck(user.id, deck);
    const runId = crypto.randomUUID();

    const streamed = await events(
      await generate(aiRequest("/api/ai/generate", cookie, { prompt: "Q3 roadmap", outline, outlineIndexes: [0, 1, 2], afterSlideId: null }, runId, deck.id)),
    );
    expect(streamed.at(-1)).toEqual({ type: "done" });

    const [run] = await db.select().from(aiRuns).where(eq(aiRuns.id, runId));
    expect(run).toMatchObject({ userId: user.id, deckId: deck.id, kind: "generate", status: "succeeded" });
    expect(run.expiresAt.getTime() - run.createdAt.getTime()).toBe(7 * DAY_MS);
    expect(readAiRunRequest(run)).toMatchObject({ ok: true, value: { kind: "generate", request: { outline } } });

    const steps = await db.select().from(aiSteps).where(eq(aiSteps.runId, runId)).orderBy(aiSteps.seq);
    expect(steps.map((step) => [step.kind, step.status])).toEqual([
      ["slide_generate", "succeeded"],
      ["slide_generate", "succeeded"],
      ["slide_generate", "succeeded"],
    ]);
    const chartStep = readAiStepRow(steps[1]);
    if (!chartStep.ok) throw new Error(chartStep.problem);
    expect(chartStep.value).toMatchObject({ label: "Slide 2 · Key numbers", attempts: 1, output: { valid: true, errors: [] }, operation: { type: "slide.add" } });
    expect(JSON.parse(chartStep.value.output?.raw ?? "")).toMatchObject({ layout: "content", title: "Key numbers" });

    const activity = await (await listRunsRoute(new Request(`${ORIGIN}/api/decks/${deck.id}/runs`, { headers: { cookie } }), { params: Promise.resolve({ deckId: deck.id }) })).json();
    expect(activity.runs).toHaveLength(1);
    expect(activity.runs[0]).toMatchObject({ id: runId, kind: "generate", status: "succeeded", title: "Write 3 slides" });
    expect(activity.runs[0].steps.map((step: { label: string }) => step.label)).toEqual(["Slide 1 · Q3 Roadmap", "Slide 2 · Key numbers", "Slide 3 · Plan"]);
    expect(JSON.stringify(activity)).not.toContain('"raw"'); // the model's raw output stays on the server
  });
});

describe("a run on a chosen model (Phase 2)", () => {
  test("saves the model with the request and with every step, and the dumps read back as valid", async () => {
    const { user, cookie } = await signedIn();
    const deck = deckWith();
    await saveDeck(user.id, deck);
    const runId = crypto.randomUUID();

    const streamed = await events(
      await generate(
        aiRequest("/api/ai/generate", cookie, { prompt: "Q3 roadmap", outline, outlineIndexes: [0, 1], afterSlideId: null, model: "groq:openai/gpt-oss-120b" }, runId, deck.id),
      ),
    );
    expect(streamed.at(-1)).toEqual({ type: "done" });

    const [run] = await db.select().from(aiRuns).where(eq(aiRuns.id, runId));
    expect(readAiRunRequest(run)).toMatchObject({ ok: true, value: { request: { model: "groq:openai/gpt-oss-120b" } } });
    const steps = await db.select().from(aiSteps).where(eq(aiSteps.runId, runId)).orderBy(aiSteps.seq);
    expect(steps).toHaveLength(2);
    for (const step of steps) {
      expect(readAiStepRow(step)).toMatchObject({ ok: true, value: { model: { name: "groq:openai/gpt-oss-120b" } } });
    }
  });
});

describe("a chat turn", () => {
  test("saves its rounds and tool calls, without the deck, including a change the tool rejected", async () => {
    const { user, cookie } = await signedIn();
    const deck = deckWith(
      contentSlide("slide_aaa", [bullets("b1", ["Growth"])]),
      contentSlide("slide_bbb", [bullets("b2", ["Short"])]),
      contentSlide("slide_ccc", [bullets("b3", ["Asks"])]),
    );
    await saveDeck(user.id, deck);

    const deleteRun = crypto.randomUUID();
    await events(await chat(aiRequest("/api/ai/chat", cookie, { deck, messages: [{ role: "user", content: "Delete slide 3" }], selectedSlideId: null }, deleteRun, deck.id)));
    const deleteSteps = await db.select().from(aiSteps).where(eq(aiSteps.runId, deleteRun)).orderBy(aiSteps.seq);
    expect(deleteSteps.map((step) => [step.kind, step.status])).toEqual([
      ["chat_round", "succeeded"],
      ["tool_call", "succeeded"],
      ["chat_round", "succeeded"],
    ]);
    expect(readAiStepRow(deleteSteps[1])).toMatchObject({ ok: true, value: { label: "Deleted slide 3.", toolName: "delete_slide", parentSeq: 0 } });
    const [run] = await db.select().from(aiRuns).where(eq(aiRuns.id, deleteRun));
    expect(run.request).not.toHaveProperty("deck");

    // Nothing to shorten: the tool refuses the change, and the refused response is kept.
    const noChangeRun = crypto.randomUUID();
    await events(await chat(aiRequest("/api/ai/chat", cookie, { deck, messages: [{ role: "user", content: "Make slide 2 more concise" }], selectedSlideId: null }, noChangeRun, deck.id)));
    const [, toolStep] = await db.select().from(aiSteps).where(eq(aiSteps.runId, noChangeRun)).orderBy(aiSteps.seq);
    expect(toolStep.status).toBe("skipped");
    expect(readAiStepRow(toolStep)).toMatchObject({ ok: true, value: { output: { valid: false, errors: [expect.stringContaining("Nothing was changed")] } } });
  });
});

describe("logging is best-effort", () => {
  test("the AI still answers when the database can't be used", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const broken = new Proxy({}, { get: () => () => { throw new Error("connection refused"); } }) as Database;
    const log = await startRunLog(broken, { runId: crypto.randomUUID(), userId: crypto.randomUUID(), deckId: null, kind: "generate", request: {} });
    const streamed: AiStreamEvent[] = [];

    await generateSlides({ prompt: "Q3", outline, outlineIndexes: [0], afterSlideId: null, signal: new AbortController().signal, emit: (event) => streamed.push(event), steps: createSteps({ emit: (event) => streamed.push(event), log }) });
    await log.finish("succeeded");

    expect(streamed.at(-1)).toEqual({ type: "done" });
    expect(await openRunLog(() => broken, { runId: crypto.randomUUID(), userId: crypto.randomUUID(), deckId: null, kind: "chat", request: {} })).not.toBeNull();
    expect(await openRunLog(() => { throw new Error("DATABASE_URL is not set"); }, { runId: crypto.randomUUID(), userId: crypto.randomUUID(), deckId: null, kind: "chat", request: {} })).toBeNull();
  });

  test("an outline drafted for a presentation that is only saved when approved joins its activity (M6)", async () => {
    const { user } = await signedIn();
    const mallory = await signedIn(testEmail("mallory", "evil.io"));
    const deck = deckWith();
    const runId = crypto.randomUUID();
    const log = await startRunLog(db, { runId, userId: user.id, deckId: deck.id, kind: "outline", request: { prompt: "Q3", slideCount: 3 } });
    await log.finish("succeeded");
    const malloryRun = crypto.randomUUID();
    await (await startRunLog(db, { runId: malloryRun, userId: mallory.user.id, deckId: deck.id, kind: "outline", request: { prompt: "Q3", slideCount: 3 } })).finish("succeeded");
    expect((await db.select().from(aiRuns).where(eq(aiRuns.id, runId)))[0].deckId).toBeNull();
    // Listed for the planned presentation already, e.g. by an Activity tab that opens before the first save lands.
    expect((await listRuns(db, user.id, deck.id)).map((run) => run.id)).toEqual([runId]);

    // The outline is approved: the presentation is created and saved for the first time.
    await saveDeckToDb(db, { id: user.id, name: user.name }, deck, null, "ai");

    expect((await db.select().from(aiRuns).where(eq(aiRuns.id, runId)))[0].deckId).toBe(deck.id);
    expect((await db.select().from(aiRuns).where(eq(aiRuns.id, malloryRun)))[0].deckId).toBeNull(); // only the owner's runs
    expect((await listRuns(db, user.id, deck.id)).map((run) => run.id)).toEqual([runId]);
  });

  test("a presentation saved while its outline is drafted is linked when the run ends", async () => {
    const { user } = await signedIn();
    const deck = deckWith();
    const runId = crypto.randomUUID();
    const log = await startRunLog(db, { runId, userId: user.id, deckId: deck.id, kind: "outline", request: { prompt: "Q3", slideCount: 3 } });

    await saveDeck(user.id, deck); // the Home page's first save lands during the draft
    await log.finish("succeeded");

    const [run] = await db.select().from(aiRuns).where(eq(aiRuns.id, runId));
    expect(run).toMatchObject({ deckId: deck.id, status: "succeeded" });
  });

  test("another user sees none of it", async () => {
    const { user } = await signedIn();
    const deck = deckWith();
    await saveDeck(user.id, deck);
    await db.insert(aiRuns).values({ id: crypto.randomUUID(), userId: user.id, deckId: deck.id, kind: "chat", request: { messages: [], selectedSlideId: null } });
    const mallory = await signedIn(testEmail("mallory", "evil.io"));

    const response = await listRunsRoute(new Request(`${ORIGIN}/api/decks/${deck.id}/runs`, { headers: { cookie: mallory.cookie } }), { params: Promise.resolve({ deckId: deck.id }) });

    expect(await response.json()).toEqual({ runs: [] });
  });
});

test("the browser uses the run and step values the database accepts", () => {
  expect(AI_RUN_KINDS).toEqual(DB_RUN_KINDS);
  expect(AI_RUN_STATUSES).toEqual(DB_RUN_STATUSES);
  expect(AI_STEP_EVENT_KINDS).toEqual(AI_STEP_KINDS);
  expect(AI_STEP_EVENT_STATUSES).toEqual(AI_STEP_STATUSES);
});
