import { afterEach, expect, test, vi } from "vitest";
import { evalRunOptions } from "../options";

afterEach(() => vi.unstubAllEnvs());

const judges = { judge: "gemini:gemini-3.8-flash", altJudge: "groq:openai/gpt-oss-120b" };

test("offers the server's models plus the suggested models of each provider with a key; others are shown as not set up", () => {
  vi.stubEnv("AI_MODE", "live");
  vi.stubEnv("GEMINI_API_KEY", "");

  const options = evalRunOptions(judges, {});
  const byKey = Object.fromEntries(options.models.map((model) => [model.key, model]));

  expect(options).toMatchObject({ enabled: true, mode: "live", judge: judges.judge, limits: { maxRunning: 3, maxQueued: 10 } });
  expect(byKey["groq:openai/gpt-oss-120b"]).toEqual({ key: "groq:openai/gpt-oss-120b", label: "GPT-OSS 120B", providerLabel: "Groq", note: null, configured: true });
  expect(byKey["groq:moonshotai/kimi-k2-instruct-0905"]).toMatchObject({ label: "Kimi K2 Instruct", configured: true, note: "Built for tool use, no reasoning step" });
  expect(byKey["gemini:gemini-3.8-flash"]).toMatchObject({ configured: false, note: "GEMINI_API_KEY isn't set on the server" });
  expect(byKey["gemini:gemini-3.5-flash"]).toBeUndefined();
  expect(options.cases).toHaveLength(21);
  expect(options.cases[0]).toEqual({ id: "EC-01", title: "Outline follows the brief", task: "outline" });
});

test("EVAL_DASHBOARD_RUNS=off turns the form off", () => {
  expect(evalRunOptions(judges, { EVAL_DASHBOARD_RUNS: "off" }).enabled).toBe(false);
});
