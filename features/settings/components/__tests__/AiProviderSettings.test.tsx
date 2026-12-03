import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, test } from "vitest";
import { server } from "@/testing/msw/server";
import { AiProviderSettings } from "../AiProviderSettings";

type ProviderView = {
  id: "sarvam" | "groq" | "gemini";
  label: string;
  keySource: "user" | "server" | "none";
  keyLast4: string | null;
  keyUnreadable: boolean;
  models: string[];
  fallbackModels: string[];
  modelsSource: "user" | "server";
  serverModels: string[];
  suggestions: Array<{ modelId: string; note: string }>;
};

const provider = (id: ProviderView["id"], label: string, models: string[], extra: Partial<ProviderView> = {}): ProviderView => ({
  id, label, keySource: "server", keyLast4: null, keyUnreadable: false, models, fallbackModels: [], modelsSource: "server", serverModels: models, suggestions: [], ...extra,
});

function settings(groq: Partial<ProviderView> = {}, extra: Record<string, unknown> = {}) {
  return {
    canSaveKeys: true,
    defaultModel: null,
    effectiveDefault: "sarvam:sarvam-105b",
    models: [
      { key: "sarvam:sarvam-105b", providerLabel: "Sarvam", label: "Sarvam 105B", available: true },
      { key: "groq:openai/gpt-oss-120b", providerLabel: "Groq", label: "GPT-OSS 120B", available: true },
    ],
    providers: [
      provider("sarvam", "Sarvam", ["sarvam-105b"]),
      provider("groq", "Groq", ["openai/gpt-oss-120b"], {
        suggestions: [{ modelId: "moonshotai/kimi-k2-instruct-0905", note: "Built for tool use, no reasoning step" }],
        ...groq,
      }),
      provider("gemini", "Gemini", ["gemini-3.8-flash"], { keySource: "none", fallbackModels: ["gemini-3.7-flash"] }),
    ],
    ...extra,
  };
}

/** Serves the settings and records every change; each PATCH answers with `after(change)`. */
function mockSettings(initial: ReturnType<typeof settings>, after: (change: Record<string, unknown>) => ReturnType<typeof settings> = () => initial) {
  const changes: Array<Record<string, unknown>> = [];
  server.use(
    http.get("*/api/settings/ai", () => HttpResponse.json(initial)),
    http.patch("*/api/settings/ai", async ({ request }) => {
      const change = (await request.json()) as Record<string, unknown>;
      changes.push(change);
      return HttpResponse.json(after(change));
    }),
  );
  return changes;
}

const groqCard = async () => within((await screen.findByRole("heading", { name: "Groq" })).closest("section") ?? document.body);

describe("AI provider settings", () => {
  test("shows each provider's key status without ever showing a key", async () => {
    mockSettings(settings({ keySource: "user", keyLast4: "1234" }));
    render(<AiProviderSettings />);

    const groq = await groqCard();
    expect(groq.getByText("Your key ••••1234")).toBeInTheDocument();
    expect(groq.getByLabelText("Your Groq API key")).toHaveAttribute("type", "password");
    expect(groq.getByLabelText("Your Groq API key")).toHaveValue("");
    expect(within(screen.getByRole("heading", { name: "Gemini" }).closest("section") ?? document.body).getByText("Not set up")).toBeInTheDocument();
  });

  test("saves a pasted key and clears the field", async () => {
    const changes = mockSettings(settings(), () => settings({ keySource: "user", keyLast4: "wxyz" }));
    const user = userEvent.setup();
    render(<AiProviderSettings />);

    const groq = await groqCard();
    await user.type(groq.getByLabelText("Your Groq API key"), "gsk_abcdwxyz");
    await user.click(groq.getByRole("button", { name: "Save key" }));

    expect(await groq.findByText("Key saved. It is encrypted and won't be shown again.")).toBeInTheDocument();
    expect(changes).toEqual([{ action: "saveKey", provider: "groq", apiKey: "gsk_abcdwxyz" }]);
    expect(groq.getByLabelText("Your Groq API key")).toHaveValue("");
    expect(groq.getByText("Your key ••••wxyz")).toBeInTheDocument();
  });

  test("tests a typed key before saving it", async () => {
    mockSettings(settings());
    const tested: unknown[] = [];
    server.use(
      http.post("*/api/settings/ai/test", async ({ request }) => {
        tested.push(await request.json());
        return HttpResponse.json({ ok: true, message: "Connected: Groq answered with GPT-OSS 120B (openai/gpt-oss-120b)." });
      }),
    );
    const user = userEvent.setup();
    render(<AiProviderSettings />);

    const groq = await groqCard();
    await user.type(groq.getByLabelText("Your Groq API key"), "gsk_typed_key");
    await user.click(groq.getByRole("button", { name: "Test connection" }));

    expect(await groq.findByText("Connected: Groq answered with GPT-OSS 120B (openai/gpt-oss-120b).")).toBeInTheDocument();
    expect(tested).toEqual([{ provider: "groq", apiKey: "gsk_typed_key" }]);
  });

  test("adds a suggested model with one click and saves the list", async () => {
    const changes = mockSettings(settings(), () =>
      settings({ models: ["openai/gpt-oss-120b", "moonshotai/kimi-k2-instruct-0905"], modelsSource: "user", suggestions: [] }),
    );
    const user = userEvent.setup();
    render(<AiProviderSettings />);

    const groq = await groqCard();
    await user.click(groq.getByRole("button", { name: "moonshotai/kimi-k2-instruct-0905: Built for tool use, no reasoning step" }));
    await user.click(groq.getByRole("button", { name: "Save models" }));

    expect(await groq.findByText("Models saved. The model chooser now lists them.")).toBeInTheDocument();
    expect(changes).toEqual([{ action: "saveModels", provider: "groq", models: ["openai/gpt-oss-120b", "moonshotai/kimi-k2-instruct-0905"], fallbackModels: [] }]);
    expect(groq.getByRole("button", { name: "Use the server's models" })).toBeInTheDocument();
  });

  test("sets the account's default model", async () => {
    const changes = mockSettings(settings());
    const user = userEvent.setup();
    render(<AiProviderSettings />);

    await user.selectOptions(await screen.findByLabelText("Default model for your account"), "groq:openai/gpt-oss-120b");

    expect(changes).toEqual([{ action: "setDefaultModel", model: "groq:openai/gpt-oss-120b" }]);
  });

  test("explains that keys can't be saved without the server secret", async () => {
    mockSettings(settings({}, { canSaveKeys: false }));
    const user = userEvent.setup();
    render(<AiProviderSettings />);

    expect(await screen.findByText(/Saving your own API keys needs AI_KEYS_SECRET on the server/)).toBeInTheDocument();
    const groq = await groqCard();
    await user.type(groq.getByLabelText("Your Groq API key"), "gsk_abcdwxyz");
    expect(groq.getByRole("button", { name: "Save key" })).toBeDisabled();
  });
});
