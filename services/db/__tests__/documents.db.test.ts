import { eq, sql } from "drizzle-orm";
import { describe, expect, test, vi } from "vitest";
import { setupTestDb } from "@/testing/db/test-db";
import { insertDeck, insertUser, sampleDeck } from "@/testing/db/rows";
import { keepValid, readAiRunRequest, readAiStepRow, readDeckRow } from "../documents";
import { aiRuns, aiSteps, decks } from "../schema";

const db = setupTestDb();

describe("deck documents", () => {
  test("come back from the database as the same valid deck", async () => {
    const user = await insertUser(db);
    const deck = sampleDeck();
    await insertDeck(db, user.id, deck);

    const [row] = await db.select().from(decks).where(eq(decks.id, deck.id));

    expect(readDeckRow(row)).toEqual({ ok: true, value: deck });
  });

  test("that were changed outside the app are reported instead of used", async () => {
    const user = await insertUser(db);
    const deck = sampleDeck();
    await insertDeck(db, user.id, deck);
    // Someone edits the JSON directly: the slide loses its layout.
    await db.execute(sql`update decks set doc = doc #- '{slides,0,layout}' where id = ${deck.id}`);

    const [row] = await db.select().from(decks).where(eq(decks.id, deck.id));
    const result = readDeckRow(row);

    expect(result.ok).toBe(false);
    expect(result.ok ? "" : result.problem).toContain(deck.id);
  });

  test("with an unknown shape version are not guessed at", () => {
    const deck = sampleDeck();
    expect(readDeckRow({ id: deck.id, doc: deck, docVersion: 3 })).toMatchObject({ ok: false });
  });

  test("in a listing: invalid rows are skipped and logged, valid ones kept", async () => {
    const user = await insertUser(db);
    const good = sampleDeck("Good deck");
    const bad = sampleDeck("Bad deck");
    await insertDeck(db, user.id, good);
    await insertDeck(db, user.id, bad);
    await db.execute(sql`update decks set doc = jsonb_set(doc, '{themeId}', '"neon-pink"') where id = ${bad.id}`);
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const rows = await db.select().from(decks).where(eq(decks.userId, user.id));
    const valid = keepValid(rows, readDeckRow);

    expect(valid.map((deck) => deck.title)).toEqual(["Good deck"]);
    expect(logged).toHaveBeenCalledWith("Skipped an invalid database row:", expect.stringContaining(bad.id));
  });
});

describe("AI run requests", () => {
  test("are validated with the request schema of their kind", async () => {
    const user = await insertUser(db);
    const [outline] = await db
      .insert(aiRuns)
      .values({ id: crypto.randomUUID(), userId: user.id, kind: "outline", request: { prompt: "Q3 roadmap", slideCount: 6 } })
      .returning();
    const [broken] = await db
      .insert(aiRuns)
      .values({ id: crypto.randomUUID(), userId: user.id, kind: "outline", request: { prompt: "Q3 roadmap", slideCount: 99 } })
      .returning();

    // Saved before briefs existed (M6): read with the default brief.
    expect(readAiRunRequest(outline)).toEqual({
      ok: true,
      value: { kind: "outline", request: { prompt: "Q3 roadmap", slideCount: 6, brief: { audience: "", tone: "neutral", length: "balanced" } } },
    });
    expect(readAiRunRequest(broken)).toMatchObject({ ok: false });
  });

  test("for chat never carry the deck snapshot", () => {
    const request = {
      messages: [{ role: "user", content: "Make slide 1 shorter" }],
      selectedSlideId: null,
      deck: sampleDeck(),
    };
    const result = readAiRunRequest({ id: "run", kind: "chat", request });
    expect(result.ok && "deck" in result.value.request).toBe(false);
  });
});

describe("AI step dumps", () => {
  test("keep the known fields and drop anything else", async () => {
    const user = await insertUser(db);
    const [run] = await db
      .insert(aiRuns)
      .values({ id: crypto.randomUUID(), userId: user.id, kind: "generate", request: {} })
      .returning();
    const dump = {
      v: 1,
      label: "Slide 3 · Q3 priorities by team",
      outlineIndex: 2,
      attempts: 2,
      output: { raw: '{"layout":"content"}', valid: false, errors: ['Use the "two-column" layout from the outline.'] },
      injected: "<script>alert(1)</script>",
    };
    const [row] = await db.insert(aiSteps).values({ runId: run.id, seq: 0, kind: "slide_generate", status: "failed", dump }).returning();

    const result = readAiStepRow(row);

    expect(result.ok).toBe(true);
    expect(result.ok && result.value).not.toHaveProperty("injected");
    expect(result.ok && result.value.output?.errors).toHaveLength(1);
  });

  test("with an unknown version or an invalid deck operation are rejected", () => {
    expect(readAiStepRow({ id: "s1", dump: { v: 2, label: "Future step" } })).toMatchObject({ ok: false });
    expect(
      readAiStepRow({ id: "s2", dump: { v: 1, label: "Tool call", operation: { type: "slide.explode", slideId: "x" } } }),
    ).toMatchObject({ ok: false });
  });
});
