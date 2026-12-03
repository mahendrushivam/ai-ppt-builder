import { useEffect, useState } from "react";
import { z } from "zod";

/*
 * The models the server offers (`GET /api/ai/models`), loaded once per page. Validated like every response.
 */

const modelOptionSchema = z.object({
  key: z.string().max(120),
  provider: z.enum(["sarvam", "groq", "gemini"]),
  providerLabel: z.string().max(40),
  modelId: z.string().max(110),
  label: z.string().max(120),
  available: z.boolean(),
  isDefault: z.boolean(),
  missingKey: z.string().max(40).optional(),
  /** The model's result in the latest evaluation run (Phase 2, M6). */
  evaluation: z
    .object({
      runId: z.uuid(),
      createdAt: z.string().max(40),
      mode: z.enum(["mock", "live"]),
      passed: z.int().min(0),
      total: z.int().min(0),
      judgeMean: z.number().nullable(),
    })
    .optional(),
});
const modelsResponseSchema = z.object({ models: z.array(modelOptionSchema).max(50), defaultModel: z.string().max(120), mock: z.boolean() });

export type ModelOption = z.infer<typeof modelOptionSchema>;
export type AiModels = z.infer<typeof modelsResponseSchema>;
export type AiModelsState = { status: "loading" } | { status: "ready"; models: AiModels } | { status: "failed" };

let pending: Promise<AiModels | null> | null = null;

function loadModels(): Promise<AiModels | null> {
  pending ??= fetch(new URL("/api/ai/models", window.location.href), { cache: "no-store" })
    .then(async (response) => {
      const parsed = modelsResponseSchema.safeParse(response.ok ? await response.json() : null);
      if (!parsed.success) throw new Error(`The model list couldn't be loaded (${response.status}).`);
      return parsed.data;
    })
    .catch((error: unknown) => {
      console.error(error);
      pending = null; // try again next time a chooser mounts
      return null;
    });
  return pending;
}

/** For tests: forget the loaded list. */
export function resetAiModels(): void {
  pending = null;
}

export function useAiModels(): AiModelsState {
  const [state, setState] = useState<AiModelsState>({ status: "loading" });
  useEffect(() => {
    let active = true;
    void loadModels().then((models) => {
      if (active) setState(models ? { status: "ready", models } : { status: "failed" });
    });
    return () => {
      active = false;
    };
  }, []);
  return state;
}
