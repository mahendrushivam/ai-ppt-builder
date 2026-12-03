import { describe, expect, test } from "vitest";
import { caseResult, GROQ, judged } from "@/testing/evals";
import { failureReason, formatTokens, signed, summarizeCell } from "../utils/format";

describe("summarizeCell", () => {
  const passed = (rep: number, mean: number) =>
    caseResult({ caseId: "EC-01", model: GROQ.model, rep, judge: judged(mean) });

  test("a passed case shows the judge's mean over its repeats", () => {
    expect(summarizeCell([passed(1, 4), passed(2, 4.4)], 2)).toEqual({ kind: "passed", judgeMean: 4.2, reps: 2 });
    expect(summarizeCell([caseResult({ caseId: "EC-09", model: GROQ.model, judge: null })], 1)).toEqual({ kind: "passed", judgeMean: null, reps: 1 });
  });

  test("a failure wins, with the first failed check's detail; an unfinished cell waits", () => {
    const failed = caseResult({ caseId: "EC-08", model: GROQ.model, status: "failed", checks: [{ id: "only-changed", label: "Only slide 3 changed", passed: false, detail: "slide 5 also changed" }] });

    expect(summarizeCell([passed(1, 4), failed], 2)).toEqual({ kind: "failed", reason: "slide 5 also changed", passedReps: 1, reps: 2 });
    expect(summarizeCell([passed(1, 4)], 2)).toEqual({ kind: "pending" });
    expect(summarizeCell([], 1)).toEqual({ kind: "pending" });
  });

  test("not run and provider errors are told apart from failures", () => {
    expect(summarizeCell([caseResult({ caseId: "EC-01", model: GROQ.model, status: "not_run", error: "Groq is busy right now." })], 1)).toMatchObject({ kind: "not_run" });
    expect(summarizeCell([caseResult({ caseId: "EC-01", model: GROQ.model, status: "error", error: "Groq is unavailable." })], 1)).toMatchObject({ kind: "error" });
  });
});

describe("failureReason", () => {
  test("uses a short check detail, else counts the failed checks, or names the judge dimension that scored low", () => {
    const longDetail = caseResult({ caseId: "EC-03", model: GROQ.model, status: "failed", checks: [{ id: "x", label: "Bullets are short", passed: false, detail: "3 of 12 bullets are over 8 words, the longest is 14" }] });
    const judge = caseResult({ caseId: "EC-01", model: GROQ.model, status: "failed" });
    if (judge.judge?.status === "judged") judge.judge.scores.J1 = { score: 3, reason: "Thin" };

    expect(failureReason(longDetail)).toBe("1 check failed");
    expect(failureReason(judge)).toBe("J1 scored 3");
  });
});

test("numbers are shown compactly, with their sign", () => {
  expect([formatTokens(950), formatTokens(5000), formatTokens(190_400)]).toEqual(["950", "5.0K", "190K"]);
  expect([signed(2), signed(-1), signed(0), signed(0.25, 1)]).toEqual(["+2", "−1", "±0", "+0.3"]);
});
