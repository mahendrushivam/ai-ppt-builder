import { describe, expect, test, vi } from "vitest";
import type { RunLog } from "../run-log";
import { createSteps } from "../steps";

describe("createSteps with a model", () => {
  test("saves the run's current model with each step, read when the step ends", () => {
    const saveStep = vi.fn();
    const log: RunLog = { runId: "run", saveStep, finish: async () => {} };
    let current = "gemini:gemini-3.8-flash";
    const steps = createSteps({ emit: () => {}, log, modelKey: () => current });

    const step = steps.start("slide_generate", "Slide 1 · Q3");
    current = "gemini:gemini-3.7-flash"; // the run moved to a fallback model while the step ran
    step.finish({ status: "succeeded" });

    expect(saveStep).toHaveBeenCalledWith(expect.objectContaining({ dump: expect.objectContaining({ model: { name: "gemini:gemini-3.7-flash" } }) }));
  });

  test("leaves the model out when the run has none (before Phase 2 callers)", () => {
    const saveStep = vi.fn();
    createSteps({ emit: () => {}, log: { runId: "run", saveStep, finish: async () => {} } }).start("chat_round", "Round 1").finish({ status: "succeeded" });

    expect(saveStep.mock.calls[0][0].dump).not.toHaveProperty("model");
  });
});
