import { describe, expect, test } from "vitest";
import { caseResult, GROQ, judged, SARVAM } from "@/testing/evals";
import { compareResults } from "../compare";


describe("compareResults", () => {
  test("compares each model on the cases both runs have", () => {
    const previous = [
      caseResult({ caseId: "EC-01", model: SARVAM.model, status: "failed", judge: judged(3.5) }),
      caseResult({ caseId: "EC-02", model: SARVAM.model, judge: judged(4) }),
      caseResult({ caseId: "EC-03", model: SARVAM.model, status: "failed" }),
    ];
    const current = [
      caseResult({ caseId: "EC-01", model: SARVAM.model, judge: judged(4.5) }),
      caseResult({ caseId: "EC-02", model: SARVAM.model, judge: judged(4) }),
      caseResult({ caseId: "EC-04", model: SARVAM.model }),
    ];

    expect(compareResults(current, previous)).toEqual({ [SARVAM.model]: { sharedCases: 2, passed: 1, judgeMean: 0.5 } });
  });

  test("a model the previous run didn't have gets no change", () => {
    expect(compareResults([caseResult({ caseId: "EC-01", model: GROQ.model })], [caseResult({ caseId: "EC-01", model: SARVAM.model })])).toEqual({});
  });

  test("runs with different repeats are compared by pass rate", () => {
    const previous = [caseResult({ caseId: "EC-01", model: GROQ.model, status: "failed", judge: null })];
    const current = [1, 2, 3].map((rep) => caseResult({ caseId: "EC-01", model: GROQ.model, rep, status: rep === 3 ? "failed" : "passed", judge: null }));

    expect(compareResults(current, previous)).toEqual({ [GROQ.model]: { sharedCases: 1, passed: 1, judgeMean: null } });
  });
});
