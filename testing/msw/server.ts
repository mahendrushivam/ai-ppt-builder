import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";

/**
 * The models the server offers by default (Phase 2), as `GET /api/ai/models` answers with the dummy keys from
 * .env.test. A default handler, because the model chooser in the prompt form and chat loads it on every render.
 */
export const DEFAULT_AI_MODELS = {
  models: [
    { key: "sarvam:sarvam-105b", provider: "sarvam", providerLabel: "Sarvam", modelId: "sarvam-105b", label: "Sarvam 105B", available: true, isDefault: true },
    { key: "groq:openai/gpt-oss-120b", provider: "groq", providerLabel: "Groq", modelId: "openai/gpt-oss-120b", label: "GPT-OSS 120B", available: true, isDefault: false },
    { key: "gemini:gemini-3.8-flash", provider: "gemini", providerLabel: "Gemini", modelId: "gemini-3.8-flash", label: "Gemini 3.8 Flash", available: true, isDefault: false },
  ],
  defaultModel: "sarvam:sarvam-105b",
  mock: false,
};

/** Shared MSW server started in `testing/setup.ts`. Tests add handlers with `server.use(...)`; defaults stay after a reset. */
export const server = setupServer(http.get("*/api/ai/models", () => HttpResponse.json(DEFAULT_AI_MODELS)));
