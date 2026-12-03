import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { setupTestDb } from "@/testing/db/test-db";
import { insertUser } from "@/testing/db/rows";
import { deleteExpiredRows, deleteExpiredRowsAtMostHourly, notExpired, resetCleanupThrottle } from "../retention";
import { aiRuns, aiSteps, sessions } from "../schema";

const db = setupTestDb();
const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

beforeEach(() => resetCleanupThrottle());

/** A run created `ageDays` ago with the standard 7-day expiry, plus one step. */
async function insertRunAged(userId: string, ageDays: number) {
  const createdAt = new Date(Date.now() - ageDays * DAY_MS);
  const expiresAt = new Date(createdAt.getTime() + 7 * DAY_MS);
  const [run] = await db
    .insert(aiRuns)
    .values({ id: crypto.randomUUID(), userId, kind: "chat", request: {}, createdAt, expiresAt })
    .returning();
  await db
    .insert(aiSteps)
    .values({ runId: run.id, seq: 0, kind: "chat_round", status: "succeeded", dump: { v: 1, label: "Round 1" }, createdAt, expiresAt });
  return run;
}

describe("deleteExpiredRows", () => {
  test("deletes AI data older than 7 days and expired sessions, keeping everything else", async () => {
    const user = await insertUser(db);
    const old = await insertRunAged(user.id, 8);
    const recent = await insertRunAged(user.id, 6);
    await db.insert(sessions).values([
      { userId: user.id, tokenHash: "a".repeat(64), createdAt: new Date(Date.now() - 9 * DAY_MS), expiresAt: new Date(Date.now() - DAY_MS) },
      { userId: user.id, tokenHash: "b".repeat(64), expiresAt: new Date(Date.now() + DAY_MS) },
    ]);

    const result = await deleteExpiredRows(db);

    expect(result).toEqual({ stepsDeleted: 1, runsDeleted: 1, sessionsDeleted: 1 });
    expect((await db.select({ id: aiRuns.id }).from(aiRuns)).map((run) => run.id)).toEqual([recent.id]);
    expect(await db.$count(aiSteps, eq(aiSteps.runId, old.id))).toBe(0);
    expect(await db.$count(sessions)).toBe(1);
  });
});

describe("notExpired", () => {
  test("hides expired AI data from reads even before cleanup has run", async () => {
    const user = await insertUser(db);
    await insertRunAged(user.id, 8);
    const recent = await insertRunAged(user.id, 1);

    const visible = await db
      .select({ id: aiRuns.id })
      .from(aiRuns)
      .where(and(eq(aiRuns.userId, user.id), notExpired(aiRuns.expiresAt)));

    expect(visible).toEqual([{ id: recent.id }]);
  });
});

describe("deleteExpiredRowsAtMostHourly", () => {
  test("cleans up on the first call and then at most once an hour", async () => {
    const user = await insertUser(db);
    const start = Date.now();

    expect(await deleteExpiredRowsAtMostHourly(db, start)).toBe(true);
    await insertRunAged(user.id, 8);
    expect(await deleteExpiredRowsAtMostHourly(db, start + 30 * 60 * 1000)).toBe(false);
    expect(await db.$count(aiRuns)).toBe(1);

    expect(await deleteExpiredRowsAtMostHourly(db, start + HOUR_MS + 1)).toBe(true);
    expect(await db.$count(aiRuns)).toBe(0);
  });

  test("never throws when the database fails", async () => {
    const broken = { execute: () => Promise.reject(new Error("connection refused")) } as unknown as typeof db;
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);

    await expect(deleteExpiredRowsAtMostHourly(broken)).resolves.toBe(true);
    expect(logged).toHaveBeenCalledWith("Deleting expired rows failed:", expect.any(Error));
  });
});
