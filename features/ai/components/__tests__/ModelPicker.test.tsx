import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, test, vi } from "vitest";
import { MODEL_CHOICE_STORAGE_KEY } from "../../hooks/use-model-choice";
import { DEFAULT_AI_MODELS, server } from "@/testing/msw/server";
import { ModelPicker } from "../ModelPicker";

const trigger = (label: string) => screen.findByRole("button", { name: `AI model: ${label}. Change model` });

describe("ModelPicker", () => {
  test("shows the server's default, and lists the models grouped by provider with the default marked", async () => {
    const user = userEvent.setup();
    render(<ModelPicker />);

    await user.click(await trigger("Sarvam 105B (Sarvam)"));

    expect(screen.getByText("AI model for building presentations")).toBeInTheDocument();
    expect(screen.getAllByRole("menuitemradio").map((item) => item.textContent)).toEqual([
      "Sarvam 105BDefaultsarvam-105b",
      "GPT-OSS 120Bopenai/gpt-oss-120b",
      "Gemini 3.8 Flashgemini-3.8-flash",
    ]);
    expect(screen.getByRole("menuitemradio", { name: /Sarvam 105B/ })).toHaveAttribute("aria-checked", "true");
  });

  test("can be operated with the keyboard, and remembers the choice in this browser", async () => {
    const user = userEvent.setup();
    render(<ModelPicker />);

    (await trigger("Sarvam 105B (Sarvam)")).focus();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(screen.getByRole("menuitemradio", { name: /Sarvam 105B/ })).toHaveFocus());
    await user.keyboard("{ArrowDown}{ArrowDown}{Enter}");

    expect(await trigger("Gemini 3.8 Flash (Gemini)")).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(MODEL_CHOICE_STORAGE_KEY) ?? "null")).toEqual({ version: 1, model: "gemini:gemini-3.8-flash" });
  });

  test("choosing the default again stores no choice, so a later change of the server's default applies", async () => {
    localStorage.setItem(MODEL_CHOICE_STORAGE_KEY, JSON.stringify({ version: 1, model: "groq:openai/gpt-oss-120b" }));
    const user = userEvent.setup();
    render(<ModelPicker />);

    await user.click(await trigger("GPT-OSS 120B (Groq)"));
    await user.click(screen.getByRole("menuitemradio", { name: /Sarvam 105B/ }));

    expect(JSON.parse(localStorage.getItem(MODEL_CHOICE_STORAGE_KEY) ?? "null")).toEqual({ version: 1, model: null });
  });

  test("a model whose provider isn't set up is disabled, pointing to the AI provider settings", async () => {
    server.use(
      http.get("*/api/ai/models", () =>
        HttpResponse.json({
          ...DEFAULT_AI_MODELS,
          models: DEFAULT_AI_MODELS.models.map((model) => (model.provider === "gemini" ? { ...model, available: false, missingKey: "GEMINI_API_KEY" } : model)),
        }),
      ),
    );
    const user = userEvent.setup();
    render(<ModelPicker />);

    await user.click(await trigger("Sarvam 105B (Sarvam)"));

    const gemini = screen.getByRole("menuitemradio", { name: /Gemini 3.8 Flash/ });
    expect(gemini).toHaveAttribute("aria-disabled", "true");
    expect(gemini).toHaveTextContent("Not configured: add a Gemini key in AI provider settings");
    expect(screen.getByRole("menuitem", { name: "Manage providers and models" })).toHaveAttribute("href", "/settings/ai");
  });

  test("a remembered model that is no longer offered falls back to the default and is forgotten", async () => {
    localStorage.setItem(MODEL_CHOICE_STORAGE_KEY, JSON.stringify({ version: 1, model: "groq:llama-3.3-70b-versatile" }));
    render(<ModelPicker />);

    expect(await trigger("Sarvam 105B (Sarvam)")).toBeInTheDocument();
    await waitFor(() => expect(JSON.parse(localStorage.getItem(MODEL_CHOICE_STORAGE_KEY) ?? "null")).toEqual({ version: 1, model: null }));
  });

  test("if the model list can't be loaded, the server's default is used", async () => {
    server.use(http.get("*/api/ai/models", () => HttpResponse.json({ error: "down" }, { status: 500 })));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    render(<ModelPicker />);

    expect(await screen.findByText("Default model")).toBeInTheDocument();
    expect(log).toHaveBeenCalled();
  });

  test("shows each model's result in the latest evaluation, and links to the comparison", async () => {
    const evaluation = { runId: "7d9a3b8e-1111-4c1e-9a55-000000000001", createdAt: "2026-11-18T14:05:00.000Z", mode: "live", passed: 16, total: 21, judgeMean: 4.26 };
    server.use(
      http.get("*/api/ai/models", () =>
        HttpResponse.json({ ...DEFAULT_AI_MODELS, models: DEFAULT_AI_MODELS.models.map((model) => (model.provider === "groq" ? { ...model, evaluation } : model)) }),
      ),
    );
    const user = userEvent.setup();
    render(<ModelPicker />);

    await user.click(await trigger("Sarvam 105B (Sarvam)"));

    expect(screen.getByRole("menuitemradio", { name: /GPT-OSS 120B/ })).toHaveTextContent("16/21 cases · judge 4.3");
    expect(screen.getByRole("menuitemradio", { name: /Sarvam 105B/ })).not.toHaveTextContent("cases");
    expect(screen.getByRole("menuitem", { name: "How the models compare" })).toHaveAttribute("href", "/evals");
  });
});
