import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { evalRunDetailSchema, type EvalRunRequest } from "@/features/evals/schema";
import { saveEvalRun } from "@/services/db/eval-runs";
import { evalRuns } from "@/services/db/schema";
import { insertUser } from "@/testing/db/rows";
import { setupTestDb } from "@/testing/db/test-db";
import { testEmail } from "@/testing/emails";
import { MAX_RUNNING_RUNS } from "../options";
import { cancelRunFor, latestEvalStats, listRunsFor, readRunFor, startEvalRun } from "../runs";
import { drainEvalQueue, evalWorkerIdle } from "../worker";

/*
 * Runs started from the dashboard, end to end (Phase 2, M6): queued, run in the background by the in-process worker
 * through the real agents on the mock AI, judged, summarised and read back as the dashboard reads them.
 */

const db = setupTestDb();

beforeEach(() => {
  vi.stubEnv("AI_MODE", "mock");
  vi.stubEnv("AI_MOCK_LATENCY_MS", "0");
  vi.stubEnv("APP_COMMIT", "0123456789abcdef");
  // The routes' worker uses the app's database handle; these tests drive the queue themselves.
  vi.stubEnv("EVAL_WORKER", "external");
  // The judges this test expects, whatever a developer's .env sets (P3-M0 finding F14).
  vi.stubEnv("EVAL_JUDGE_MODEL", "gemini:gemini-3.8-flash");
  vi.stubEnv("EVAL_ALT_JUDGE_MODEL", "groq:openai/gpt-oss-120b");
  vi.stubEnv("EVAL_MODELS", "");
});
afterEach(() => evalWorkerIdle());

const request: EvalRunRequest = { models: ["groq:openai/gpt-oss-120b", "gemini:gemini-3.8-flash"], caseIds: ["EC-01", "EC-12"], repeats: 1 };

async function startAs(email: string, body: EvalRunRequest = request) {
  const user = await insertUser(db, email);
  const started = await startEvalRun(db, user.id, body);
  if (!started.ok) throw new Error(started.message);
  return { user, id: started.id };
}

describe("startEvalRun", () => {
  test("queues a run with the server's judges, the commit and the request; the worker runs, judges and summarises it", async () => {
    const { user, id } = await startAs(testEmail("priya", "example.com"));

    expect(await readRunFor(db, id, user.id)).toMatchObject({ status: "queued", source: "dashboard", mode: "mock", gitSha: "0123456789ab", progress: { done: 0, total: 4 }, mine: true });

    expect(await drainEvalQueue(db)).toBe(1);
    await evalWorkerIdle();

    const run = await readRunFor(db, id, user.id);
    expect(evalRunDetailSchema.safeParse(run).success).toBe(true);
    expect(run).toMatchObject({ status: "succeeded", progress: { done: 4, total: 4 }, judgeModel: "gemini:gemini-3.8-flash", triggeredBy: "Priya Sharma" });
    expect(run?.results.map((result) => `${result.caseId} ${result.model}`).sort()).toEqual([
      "EC-01 gemini:gemini-3.8-flash",
      "EC-01 groq:openai/gpt-oss-120b",
      "EC-12 gemini:gemini-3.8-flash",
      "EC-12 groq:openai/gpt-oss-120b",
    ]);
    expect(run?.summary?.models.map((model) => [model.model, model.total])).toEqual([
      ["groq:openai/gpt-oss-120b", 2],
      ["gemini:gemini-3.8-flash", 2],
    ]);
  });

  test("refuses unknown models and cases, a second active run, and runs when turned off", async () => {
    const user = await insertUser(db);

    expect(await startEvalRun(db, user.id, { ...request, models: ["groq:not-a-model"] })).toMatchObject({ ok: false, status: 400 });
    expect(await startEvalRun(db, user.id, { ...request, caseIds: ["EC-99"] })).toEqual({ ok: false, status: 400, message: "There is no case EC-99." });
    expect(await startEvalRun(db, user.id, request)).toMatchObject({ ok: true });
    expect(await startEvalRun(db, user.id, request)).toMatchObject({ ok: false, status: 409 });

    vi.stubEnv("EVAL_DASHBOARD_RUNS", "off");
    expect(await startEvalRun(db, (await insertUser(db, testEmail("other", "example.com"))).id, request)).toMatchObject({ ok: false, status: 403 });
  });

  test("a suggested model of a configured provider can be evaluated, not only the chooser's list", async () => {
    const user = await insertUser(db);

    expect(await startEvalRun(db, user.id, { ...request, models: ["groq:moonshotai/kimi-k2-instruct-0905"] })).toMatchObject({ ok: true });
  });
});

describe("the worker", () => {
  test(`runs at most ${MAX_RUNNING_RUNS} at once; the rest wait and start as places free up`, async () => {
    vi.stubEnv("AI_MOCK_LATENCY_MS", "50");
    const small: EvalRunRequest = { models: ["groq:openai/gpt-oss-120b"], caseIds: ["EC-12"], repeats: 1 };
    const ids: string[] = [];
    for (let index = 0; index <= MAX_RUNNING_RUNS; index++) ids.push((await startAs(testEmail(`user${index}`, "example.com"), small)).id);

    expect(await drainEvalQueue(db)).toBe(MAX_RUNNING_RUNS);
    const statuses = await db.select({ id: evalRuns.id, status: evalRuns.status }).from(evalRuns);
    expect(statuses.filter((row) => row.status === "running")).toHaveLength(MAX_RUNNING_RUNS);
    expect(statuses.find((row) => row.id === ids[MAX_RUNNING_RUNS])?.status).toBe("queued");

    await evalWorkerIdle();
    const finished = await db.select({ status: evalRuns.status }).from(evalRuns);
    expect(finished.every((row) => row.status === "succeeded")).toBe(true);
  });

  test("a cancelled run stops and keeps the results it has", async () => {
    // Slow enough that the run is still going when it is cancelled.
    vi.stubEnv("AI_MOCK_LATENCY_MS", "20");
    const { user, id } = await startAs(testEmail("priya", "example.com"), { ...request, caseIds: ["EC-02", "EC-03", "EC-04"] });
    await drainEvalQueue(db);
    await vi.waitFor(async () => {
      const [row] = await db.select({ done: evalRuns.progressDone }).from(evalRuns).where(eq(evalRuns.id, id));
      expect(row.done).toBeGreaterThan(0);
    });

    expect(await cancelRunFor(db, id, user.id)).toBe(true);
    await evalWorkerIdle();

    const run = await readRunFor(db, id, user.id);
    expect(run?.status).toBe("cancelled");
    expect(run?.progress.done).toBeLessThan(6);
    // The summary of a run that stopped is computed from what it has.
    expect(run?.summary?.models.reduce((sum, model) => sum + model.total, 0)).toBe(run?.results.length);
  });
});

describe("reading runs", () => {
  test("the list says who started each run and whether it is mine", async () => {
    const { user } = await startAs(testEmail("priya", "example.com"));
    await startAs(testEmail("other", "example.com"));

    const runs = await listRunsFor(db, user.id);
    expect(runs.map((run) => [run.triggeredBy, run.mine, run.status])).toEqual([
      ["Priya Sharma", false, "queued"],
      ["Priya Sharma", true, "queued"],
    ]);
  });

  test("a run is compared with the previous finished run of the same mode, per model on the shared cases", async () => {
    const previous = await startAs(testEmail("priya", "example.com"), { ...request, caseIds: ["EC-01", "EC-12", "EC-15"] });
    await drainEvalQueue(db);
    await evalWorkerIdle();
    const current = await startAs(testEmail("other", "example.com"));
    await drainEvalQueue(db);
    await evalWorkerIdle();

    const run = await readRunFor(db, current.id, current.user.id);
    expect(run?.comparison).toMatchObject({
      runId: previous.id,
      models: {
        "groq:openai/gpt-oss-120b": { sharedCases: 2, passed: 0, judgeMean: 0 },
        "gemini:gemini-3.8-flash": { sharedCases: 2, passed: 0, judgeMean: 0 },
      },
    });
    expect((await readRunFor(db, previous.id, previous.user.id))?.comparison).toBeNull();
  });

  test("the chooser gets each model's latest finished result of the current mode", async () => {
    const summary = (passed: number) => ({
      cases: ["EC-01"],
      repeats: 1,
      models: [{ model: "groq:openai/gpt-oss-120b", label: "GPT-OSS 120B", providerLabel: "Groq", passed, failed: 1 - passed, notRun: 0, total: 1, judgeMean: 4.2, judgedBy: [], p95CallMs: null, inputTokens: 0, outputTokens: 0 }],
    });
    const base = { judgeModel: "gemini:gemini-3.8-flash", altJudgeModel: "groq:openai/gpt-oss-120b", gitSha: null, config: null, results: [] };
    await saveEvalRun(db, { ...base, mode: "live", summary: summary(0) });
    const latest = await saveEvalRun(db, { ...base, mode: "live", summary: summary(1) });
    await saveEvalRun(db, { ...base, mode: "mock", summary: summary(0) });

    const stats = await latestEvalStats(() => db, "live");
    expect(stats.get("groq:openai/gpt-oss-120b")).toMatchObject({ runId: latest, passed: 1, total: 1, judgeMean: 4.2, mode: "live" });
    expect((await latestEvalStats(() => db, "mock")).get("groq:openai/gpt-oss-120b")).toMatchObject({ passed: 0, mode: "mock" });
  });
});
