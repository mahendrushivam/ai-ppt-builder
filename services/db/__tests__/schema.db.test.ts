import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { describe, expect, test } from "vitest";
import { setupTestDb } from "@/testing/db/test-db";
import { expectViolation, insertDeck, insertUser, sampleDeck } from "@/testing/db/rows";
import { aiRuns, aiSteps, decks, MAX_STEP_DUMP_BYTES, sessions, users } from "../schema";
import { testEmail } from "@/testing/emails";

const db = setupTestDb();
const DAY_MS = 24 * 60 * 60 * 1000;

async function insertRun(userId: string, deckId: string | null = null) {
  const [run] = await db
    .insert(aiRuns)
    .values({ id: crypto.randomUUID(), userId, deckId, kind: "outline", request: { prompt: "Q3", slideCount: 4 } })
    .returning();
  return run;
}

describe("users", () => {
  test("only accepts emails stored lower-cased and trimmed", async () => {
    await expectViolation(
      db.insert(users).values({ email: testEmail("Priya", "Acme.io"), name: "Priya", passwordHash: randomUUID() }),
      "users_email_normalized",
    );
    await expectViolation(db.insert(users).values({ email: "not-an-email", name: "P", passwordHash: randomUUID() }), "users_email_normalized");
  });

  test("keeps emails unique and names between 1 and 80 characters", async () => {
    await insertUser(db);
    await expectViolation(insertUser(db), "users_email_unique");
    await expectViolation(db.insert(users).values({ email: testEmail("a", "b.co"), name: "  ", passwordHash: randomUUID() }), "users_name_length");
  });
});

describe("sessions", () => {
  test("store only a SHA-256 hex hash of the token, with an expiry after creation", async () => {
    const user = await insertUser(db);
    await expectViolation(
      db.insert(sessions).values({ userId: user.id, tokenHash: "plain-token", expiresAt: new Date(Date.now() + DAY_MS) }),
      "sessions_token_hash_format",
    );
    await expectViolation(
      db.insert(sessions).values({ userId: user.id, tokenHash: "a".repeat(64), expiresAt: new Date(Date.now() - DAY_MS) }),
      "sessions_expiry_after_creation",
    );
  });
});

describe("decks", () => {
  test("use the app's deck ids and take their title from the document", async () => {
    const user = await insertUser(db);
    const row = await insertDeck(db, user.id, sampleDeck("Board update"));
    expect(row).toMatchObject({ title: "Board update", version: 0, docVersion: 2 });

    const bad = sampleDeck();
    await expectViolation(db.insert(decks).values({ id: "deck_BAD", userId: user.id, doc: { ...bad, id: "deck_BAD" } }), "decks_id_format");
  });

  test("reject a document that belongs to another deck id", async () => {
    const user = await insertUser(db);
    const deck = sampleDeck();
    await expectViolation(
      db.insert(decks).values({ id: "deck_aaaaaaaaaaaa", userId: user.id, doc: deck }),
      "decks_doc_id_matches",
    );
  });
});

describe("AI data", () => {
  test("expires 7 days after creation by default, and can't be kept longer", async () => {
    const user = await insertUser(db);
    const run = await insertRun(user.id);
    expect(run.expiresAt.getTime() - run.createdAt.getTime()).toBe(7 * DAY_MS);

    await expectViolation(
      db.insert(aiRuns).values({
        id: crypto.randomUUID(),
        userId: user.id,
        kind: "chat",
        request: {},
        expiresAt: new Date(Date.now() + 8 * DAY_MS),
      }),
      "ai_runs_retention_max",
    );
  });

  test("runs have a finish time exactly when they are no longer running", async () => {
    const user = await insertUser(db);
    const run = await insertRun(user.id);
    await expectViolation(db.update(aiRuns).set({ status: "succeeded" }).where(eq(aiRuns.id, run.id)), "ai_runs_finished_when_done");
    await db.update(aiRuns).set({ status: "succeeded", finishedAt: new Date() }).where(eq(aiRuns.id, run.id));
  });

  test("step dumps are JSON objects of at most 64 KB, numbered uniquely per run", async () => {
    const user = await insertUser(db);
    const run = await insertRun(user.id);
    const step = { runId: run.id, kind: "outline_draft" as const, status: "succeeded" as const };
    await db.insert(aiSteps).values({ ...step, seq: 0, dump: { v: 1, label: "Drafted the outline" } });

    await expectViolation(db.insert(aiSteps).values({ ...step, seq: 0, dump: { v: 1 } }), "ai_steps_run_seq_unique");
    await expectViolation(db.insert(aiSteps).values({ ...step, seq: 1, dump: ["not", "an", "object"] }), "ai_steps_dump_is_object");
    await expectViolation(
      db.insert(aiSteps).values({ ...step, seq: 2, dump: { v: 1, raw: "x".repeat(MAX_STEP_DUMP_BYTES) } }),
      "ai_steps_dump_size",
    );
  });
});

describe("deleting", () => {
  test("a deck deletes its AI runs and their steps", async () => {
    const user = await insertUser(db);
    const deck = await insertDeck(db, user.id);
    const run = await insertRun(user.id, deck.id);
    await db.insert(aiSteps).values({ runId: run.id, seq: 0, kind: "chat_round", status: "succeeded", dump: { v: 1, label: "Round 1" } });

    await db.delete(decks).where(eq(decks.id, deck.id));

    expect(await db.$count(aiRuns)).toBe(0);
    expect(await db.$count(aiSteps)).toBe(0);
  });

  test("a user deletes everything they own", async () => {
    const user = await insertUser(db);
    const deck = await insertDeck(db, user.id);
    await insertRun(user.id, deck.id);
    await db.insert(sessions).values({ userId: user.id, tokenHash: "b".repeat(64), expiresAt: new Date(Date.now() + DAY_MS) });

    await db.delete(users).where(eq(users.id, user.id));

    const [counts] = (
      await db.execute<{ n: string }>(
        sql`select (select count(*) from decks) + (select count(*) from ai_runs) + (select count(*) from sessions) as n`,
      )
    ).rows;
    expect(Number(counts.n)).toBe(0);
  });
});
