import { eq } from "drizzle-orm";
import { describe, expect, test, vi } from "vitest";
import { SlideVisual } from "@/features/ai/types";
import type { CaseResult, EvalRunRequest, RunSummary } from "@/features/evals/schema";
import { expectViolation, insertUser } from "@/testing/db/rows";
import { setupTestDb } from "@/testing/db/test-db";
import { testEmail } from "@/testing/emails";
import {
  appendEvalResult,
  cancelEvalRun,
  claimNextEvalRun,
  finishEvalRun,
  listEvalRuns,
  markStaleEvalRuns,
  MAX_QUEUED_RUNS,
  queueEvalRun,
  readEvalRun,
  saveEvalRun,
  STALE_AFTER_SECONDS,
} from "../eval-runs";
import { evalRuns, users } from "../schema";

const db = setupTestDb();

const summary: RunSummary = {
  cases: ["EC-01"],
  repeats: 1,
  models: [
    {
      model: "groq:openai/gpt-oss-120b", label: "GPT-OSS 120B", providerLabel: "Groq", passed: 1, failed: 0, notRun: 0, total: 1,
      judgeMean: 4.3, judgedBy: ["gemini:gemini-3.8-flash"], p95CallMs: 1900, inputTokens: 1200, outputTokens: 300,
    },
  ],
};
const fine = { score: 4, reason: "Fine." };
const result: CaseResult = {
  caseId: "EC-01", caseTitle: "Outline follows the brief", task: "outline", model: "groq:openai/gpt-oss-120b", rep: 1, status: "passed",
  checks: [{ id: "slide-count", label: "Exactly 8 slides", passed: true, detail: "8 slides" }],
  judge: { status: "judged", model: "gemini:gemini-3.8-flash", scores: { J1: fine, J2: fine, J3: fine, J4: fine, J5: fine, J6: fine, J7: fine }, mean: 4, required: ["J1"], passed: true },
  durationMs: 4100, callMs: [1900], usage: { inputTokens: 1200, outputTokens: 300 }, input: { prompt: "Our Q3 roadmap" },
  output: { operations: 0, outline: { deckTitle: "Q3 Roadmap", slides: [{ title: "Q3 Roadmap", layout: "title", keyPoints: [], visual: SlideVisual.None }] } },
};
const config: EvalRunRequest = { models: ["groq:openai/gpt-oss-120b"], caseIds: ["EC-01"], repeats: 1 };
const judges = { judgeModel: "gemini:gemini-3.8-flash", altJudgeModel: "groq:openai/gpt-oss-120b" };

function queue(userId: string) {
  return queueEvalRun(db, { userId, mode: "mock", ...judges, gitSha: "abc1234", config, total: 2 });
}

async function statusOf(id: string) {
  const [row] = await db.select({ status: evalRuns.status }).from(evalRuns).where(eq(evalRuns.id, id));
  return row.status;
}

describe("runs from npm run eval", () => {
  test("are saved as finished CLI runs and read back through the dashboard's validation, newest first", async () => {
    const first = await saveEvalRun(db, { mode: "mock", ...judges, gitSha: "abc1234def", config, summary, results: [result] });
    const second = await saveEvalRun(db, { mode: "live", ...judges, gitSha: null, config: null, summary, results: [result] });

    expect((await listEvalRuns(db)).map((run) => [run.id, run.mode, run.source, run.status])).toEqual([
      [second, "live", "cli", "succeeded"],
      [first, "mock", "cli", "succeeded"],
    ]);
    expect(await readEvalRun(db, first)).toMatchObject({ id: first, gitSha: "abc1234def", config, summary, results: [result], progress: { done: 1, total: 1 }, triggeredBy: null });
  });

  test("an invalid stored run is skipped, not shown half-read", async () => {
    const [row] = await db
      .insert(evalRuns)
      .values({ mode: "live", ...judges, summary, results: [{ caseId: "nope" }] })
      .returning({ id: evalRuns.id });
    vi.spyOn(console, "error").mockImplementation(() => {});

    expect(await readEvalRun(db, row.id)).toBeNull();
    expect(await readEvalRun(db, "not-a-uuid")).toBeNull();
  });

  test("rows from before M6 read as finished CLI runs (the migration's defaults)", async () => {
    const [row] = await db.insert(evalRuns).values({ mode: "mock", ...judges, summary, results: [result] }).returning({ id: evalRuns.id });

    expect(await readEvalRun(db, row.id)).toMatchObject({ status: "succeeded", source: "cli", config: null, gitSha: null });
  });
});

describe("runs started from the dashboard", () => {
  test("each user has at most one queued or running run", async () => {
    const priya = await insertUser(db);
    const first = await queue(priya.id);

    expect(first).toMatchObject({ ok: true });
    expect(await queue(priya.id)).toEqual({ ok: false, reason: "active" });
    if (!first.ok) throw new Error("not queued");
    await cancelEvalRun(db, first.id, priya.id);
    expect(await queue(priya.id)).toMatchObject({ ok: true });
  });

  test("the queue holds at most MAX_QUEUED_RUNS runs", async () => {
    for (let index = 0; index < MAX_QUEUED_RUNS; index++) {
      const user = await insertUser(db, testEmail(`user${index}`, "example.com"));
      expect(await queue(user.id)).toMatchObject({ ok: true });
    }
    const late = await insertUser(db, testEmail("late", "example.com"));

    expect(await queue(late.id)).toEqual({ ok: false, reason: "queue_full" });
  });

  test("runs start oldest first, and never more than the limit at once", async () => {
    const ids: string[] = [];
    for (const email of ["a", "b", "c"].map((name) => testEmail(name, "example.com"))) {
      const queued = await queue((await insertUser(db, email)).id);
      if (queued.ok) ids.push(queued.id);
    }

    const first = await claimNextEvalRun(db, 2);
    const second = await claimNextEvalRun(db, 2);
    expect([first?.id, second?.id]).toEqual(ids.slice(0, 2));
    expect(first).toMatchObject({ config, total: 2 });
    expect(await claimNextEvalRun(db, 2)).toBeNull();
    expect(await statusOf(ids[2])).toBe("queued");

    await finishEvalRun(db, ids[0], { status: "succeeded", summary });
    expect((await claimNextEvalRun(db, 2))?.id).toBe(ids[2]);
  });

  test("results are appended with progress while running; a cancelled run stops accepting them", async () => {
    const priya = await insertUser(db);
    const queued = await queue(priya.id);
    if (!queued.ok) throw new Error("not queued");
    await claimNextEvalRun(db, 3);

    expect(await appendEvalResult(db, queued.id, result)).toBe(true);
    expect(await readEvalRun(db, queued.id)).toMatchObject({ status: "running", progress: { done: 1, total: 2 }, results: [result], summary: null, triggeredBy: { id: priya.id, name: "Priya Sharma" } });

    expect(await cancelEvalRun(db, queued.id, priya.id)).toBe(true);
    expect(await appendEvalResult(db, queued.id, result)).toBe(false);
    await finishEvalRun(db, queued.id, { status: "succeeded", summary });
    expect(await readEvalRun(db, queued.id)).toMatchObject({ status: "cancelled", progress: { done: 1, total: 2 }, summary: null });
  });

  test("only the user who started a run can cancel it, and only while it is active", async () => {
    const priya = await insertUser(db);
    const other = await insertUser(db, testEmail("other", "example.com"));
    const queued = await queue(priya.id);
    if (!queued.ok) throw new Error("not queued");

    expect(await cancelEvalRun(db, queued.id, other.id)).toBe(false);
    expect(await cancelEvalRun(db, queued.id, priya.id)).toBe(true);
    expect(await cancelEvalRun(db, queued.id, priya.id)).toBe(false);
  });

  test("a running run whose heartbeat stopped is marked interrupted", async () => {
    const queued = await queue((await insertUser(db)).id);
    if (!queued.ok) throw new Error("not queued");
    await claimNextEvalRun(db, 3);

    expect(await markStaleEvalRuns(db)).toBe(0);
    expect(await markStaleEvalRuns(db, new Date(Date.now() + (STALE_AFTER_SECONDS + 5) * 1000))).toBe(1);
    expect(await readEvalRun(db, queued.id)).toMatchObject({ status: "interrupted", error: expect.stringContaining("Start it again") });
  });

  test("a deleted account leaves its runs, without a name", async () => {
    const priya = await insertUser(db);
    const queued = await queue(priya.id);
    if (!queued.ok) throw new Error("not queued");
    await db.delete(users).where(eq(users.id, priya.id));

    expect(await readEvalRun(db, queued.id)).toMatchObject({ triggeredBy: null, status: "queued" });
  });

  test("the database rejects a finished run without a summary, and a malformed commit", async () => {
    await expectViolation(db.insert(evalRuns).values({ mode: "mock", ...judges, results: [], status: "succeeded" }), "eval_runs_summary_when_succeeded");
    await expectViolation(db.insert(evalRuns).values({ mode: "mock", ...judges, summary, results: [], gitSha: "main; drop" }), "eval_runs_git_sha_format");
    await expectViolation(db.insert(evalRuns).values({ mode: "mock", ...judges, summary, results: [], progressDone: 3, progressTotal: 2 }), "eval_runs_progress_valid");
  });
});
