# 07 — Phase 2: Gen AI Stack & Multi-Provider Architecture

Status: **accepted**; the time-box parts are built (note below) · Date: 2026-11-17 · [Phase 2 guide](README.md) · Part of the Phase 2 plan ([06](06-phase-2-plan.md), time-boxed; full version: [old-Plan.md](old-Plan.md))

> **What the under-5-hour time box builds from this document:** the tech-stack choice (§1, §3: thin client, no new
> dependency), the three provider profiles and tolerant parser (§4), and model keys checked on the server (§7).
> Instead of the catalog with recommendations (§5.1), models are **configured per provider in the environment**
> (`SARVAM_MODELS`, `GROQ_MODELS`, `GEMINI_MODELS`, `AI_DEFAULT_MODEL`, see [06 §3](06-phase-2-plan.md#3-configuration-the-environment-contract)).
> Auto, fallback (§5.3), per-deck and per-user defaults (§5.2) and the database columns (§8) are backlog.
> **Verified by the team (reviews 4–5):** the Groq and Gemini keys and flows work with real keys; Groq sends each answer
> as one complete chunk, Gemini streams incrementally. Both shapes are in the mocked providers and the parser tests.
> **Defaults agreed in review 3:** Sarvam `sarvam-105b`, Groq `openai/gpt-oss-120b`, Gemini `gemini-3.8-flash` with
> `gemini-3.7-flash` → `gemini-3.5-flash` as same-provider fallbacks when its quota is exhausted (a narrow form of §5.3,
> never across providers). Neither `gpt-oss-120b` nor Gemini 3.7/3.8 Flash can turn reasoning off; the lowest level is
> `low` (📦 Groq's and Google's SDKs), so the profiles send the lowest level each model allows and leave output
> headroom for forced tool calls ([06 §10](06-phase-2-plan.md#10-risks-in-this-time-box)).
> **Evaluation runs from the dashboard (review 7, M6)** add no dependency either: a **Postgres-backed job queue** in
> the existing `eval_runs` table (claimed under an advisory lock, at most 3 running, one per user, heartbeats for
> stopped processes) and an in-process worker (`services/evals/worker.ts`). On serverless hosting the same worker
> runs as its own process (`EVAL_WORKER=external`, `npm run eval:worker`). A queue service (pg-boss, BullMQ + Redis,
> Inngest) is the next step only if evaluations grow beyond one worker.
Related: [08 Evaluation pipeline & quality analyser](08-evaluation-pipeline.md) · [Phase 2 mocks](design-mocks.md)

This document covers two things you asked for: **which tech stack to use for the Gen AI agentic flow**, and **how
the app supports more than one AI provider** (at least Sarvam, Groq and Gemini).

---

## 1. Recommendation in one table

| Layer | Recommendation | Why | Kept in reserve |
|---|---|---|---|
| **Provider access** | **Extend the existing thin client** (`services/ai/api/sarvam-client.ts`) into one client for **OpenAI-compatible Chat Completions**, with one small **provider profile** per provider | All three providers offer this API. The agents, stream parser, mock mode, recorded fixtures and 300+ tests already use this wire format, so nothing above the client needs to change | Vercel AI SDK (`ai` v7 + `@ai-sdk/groq`, `@ai-sdk/google`, `@ai-sdk/openai-compatible`), if the switch triggers in §3.3 apply |
| **Agent orchestration** | **Keep the hand-written loops**: forced tool call for outline and slides, a tool loop of up to 4 rounds for chat. Add **one new agent**: the quality judge, also a forced tool call | The flows are short and fixed. Explicit loops keep retries, revision checks and step logging easy to follow and to test | LangGraph.js only if we add long-running, branching agents (e.g. research → deck) |
| **Structured output** | **Tool calls validated with zod** (today's approach). JSON Schema comes from zod (`toToolParameters`), with a **per-provider schema rewrite** only where the M0 spike shows one is needed | The assignment requires function calling. Zod validation plus one correction round already covers invalid output from any model | Provider JSON-schema response formats (`response_format: json_schema` is in both the Groq and Sarvam SDK types, 📦 §4) for the judge, if tool calls are unreliable there |
| **Model catalog & routing** | A **checked-in TypeScript catalog** of pinned model versions, their capabilities, and the **recommended model per task**. **Auto** routes each task to its recommended model, with an ordered fallback | Recommendations must change only through review (a PR), with eval evidence. Pinned versions keep eval results valid | A database-backed catalog with an admin screen, once non-engineers manage models |
| **Evaluation** | **In-house TypeScript harness** that runs the **real agents**, run through Vitest with its own config (`npm run eval`, like `npm run test:db`). LLM-as-judge goes through the same provider client | The checks need the domain code (`deckSchema`, `applyOperation`, `LENGTH_RULES`). The harness adds no new runtime dependency | Promptfoo as a runner and viewer; Langfuse or Braintrust for hosted experiment tracking |
| **Observability** | The existing **run log** (`ai_runs`, `ai_steps`) gains provider, model, token usage, latency and fallback. An internal scorecard page reads eval results | We already have step logs and the Activity view. This adds the fields needed to compare models | OpenTelemetry GenAI spans → self-hosted Langfuse, once we need cross-service traces |
| **Secrets** | One server-only env var per provider: `SARVAM_API_KEY`, `GROQ_API_KEY`, `GEMINI_API_KEY`. A provider without a key is shown as *not set up* | Same rule as Phase 1: keys never reach the browser or the repo | A secret manager (Vercel/Doppler) for CI eval keys with spend caps |
| **Testing** | **MSW + recorded SSE per provider**, plus a shared **provider contract test suite** that every provider's recordings must pass | Tests never call real APIs (the current rule). The contract suite catches provider-specific quirks | — |

**New runtime dependencies: none.** The eval runner reuses Vitest, and the judge reuses the provider client.

---

## 2. Where we start from (facts from the code)

| Fact | Where | Consequence for Phase 2 |
|---|---|---|
| One HTTP client, hard-wired to Sarvam: URL, `api-subscription-key` header, model `sarvam-105b`, `reasoning_effort: null` for "off" | `services/ai/api/sarvam-client.ts` | This file becomes the provider-neutral client. Everything Sarvam-specific moves into a profile |
| Three agents call `streamCompletion()`: outline (forced `create_outline`), slides (forced `create_slide`, one call per slide), chat (5 tools, up to 4 rounds, reasoning `low` in round 1, then `off`) | `services/ai/agents/*` | The agents get one new argument, **`model`**. Their logic doesn't change |
| The stream parser is **strict**: it requires `index` on every tool-call fragment and only knows `delta.reasoning_content` | `features/ai/utils/sarvam-stream.ts` | It must accept the other providers' shapes, e.g. Groq sends reasoning as `delta.reasoning` (see §4) |
| Errors are `SarvamError` with kinds `rate_limited · unavailable · rejected` | `sarvam-client.ts`, `agents/errors.ts` | This becomes `AiProviderError` with the same kinds plus `provider`, so messages can name the provider |
| Mock mode answers **in Sarvam wire format, through the real agents** | `services/ai/mock/*` | The mock answers for **any** selected model, so the model picker works without keys |
| **Tool schemas are large**: `CHAT_TOOLS` is **14.8 KB** of JSON Schema (≈ 3.5–4K tokens, **sent on every chat round**), `SLIDE_TOOL` 4.6 KB, `OUTLINE_TOOL` 0.8 KB. *Measured from the code on 2026-11-17* | `services/ai/tools/*` | This matters for providers with **tokens-per-minute** limits (§6). A 4-round chat turn sends the tools 4 times |
| The schemas use `oneOf` (4×), `anyOf` (13×), `const` (20×) and `default` (18×) | generated by `z.toJSONSchema` | Some providers accept only a subset of JSON Schema for tool parameters (§4, Gemini) |
| Runs and steps are logged with a JSON dump per step; no provider or model field | `services/db/schema.ts`, `services/ai/run-log.ts` | Add `model_key` (with a generated `provider`), `model_selection` and `fallback_model_key` to `ai_runs`, and usage to step dumps ([02 §10](../phase-1/02-execution-data-model.md#10-phase-2-additions-multi-provider-and-evaluation)) |

---

## 3. The agentic flow tech stack, compared

### 3.1 Options

| Option | What it is | Fit for this codebase | Main risk |
|---|---|---|---|
| **A. Thin OpenAI-compatible client + provider profiles** (recommended) | One `fetch`-based client. Each provider is a small data record: base URL, auth header, how to express "reasoning off/low", forced tool choice, schema rewrite, known response quirks | **High.** No change to agents, parser contract, mock mode, fixtures or tests. Fits the repo rule "no factories, repositories, adapters, managers, providers, wrapper components" (ImplementationPlan, *Final scope decisions*): a profile is a plain object and the client is plain functions. The `providers/` folder is named after the domain (AI providers), not that pattern | We own provider quirks (Gemini's OpenAI-compatible endpoint is a compatibility layer, ⚠ verify its tool streaming in M0) |
| B. Vercel AI SDK v7 (`streamText`, tools, provider registry) | Maintained adapters, including **Gemini's native API** (`parametersJsonSchema`, `thinkingConfig`) and Groq's | Medium. The agents would be rewritten around the SDK's stream parts, and mock mode would become a mock language model. Recorded SSE fixtures would no longer be used directly | **Fast major-version churn** (the `ai` package is at major version **7** on npm as of 2026-11-17). Sarvam goes through the generic OpenAI-compatible adapter, so its special cases (`reasoning_effort: null`) need pass-through options |
| C. LangChain.js / LangGraph.js | Chains, graph orchestration, checkpoints | Low. Our flows are 3 fixed, short loops. Heavy abstractions conflict with the repo's "keep it practical" rules | Hard to debug, large dependency, version churn |
| D. An LLM gateway (LiteLLM proxy, OpenRouter, Portkey, Vercel AI Gateway) | One OpenAI-compatible endpoint in front of many providers, with fallbacks and cost tracking | Medium. Less code for us, but a **new service to run** (LiteLLM is Python) or **a third party that sees every prompt** (privacy decision D4) | Sarvam support on hosted gateways ⚠ verify. Adds latency and another failure point |
| E. Each provider's own SDK (`sarvamai`, `groq-sdk`, `@google/genai`) | Three different request/response shapes | Low. Three code paths for the same agents | More code and more tests than A, with no benefit |

### 3.2 Why A

1. **The contract already exists.** Sarvam, Groq and Gemini all offer an OpenAI-style `chat/completions` endpoint
   with `tools`, `tool_choice` and SSE streaming. The app already speaks exactly that.
2. **The riskiest code stays untouched.** Revision checks, the chat tool loop, correction rounds, step logging and
   slide streaming are where bugs would hurt users. Option A changes none of them.
3. **Everything stays testable offline.** MSW recordings per provider drive the same parser, and the mock model
   keeps working without keys (decision D15).
4. **Small and reversible.** By my estimate, about 400–600 lines change, most of them in one folder. If the triggers below apply, the
   profile boundary is exactly where an AI SDK adapter would plug in.

### 3.3 When to switch to the AI SDK (option B)

Switch if **any** of these hold (checked at the M0 and M4 reviews):
- Gemini's OpenAI-compatible endpoint **fails the contract suite** (forced tool calls, streamed tool fragments,
  parallel calls) and the native Gemini API is needed. Writing a native adapter ourselves is then about as much
  work as adopting the SDK for that provider.
- We add **a fourth provider** whose API isn't OpenAI-compatible.
- We need **multimodal** features (image input or output, e.g. AI-generated images, decision D11).

---

## 4. Provider profiles: what differs between the three providers

![Phase 2 AI architecture](../mocks/png/p2-00a-architecture.png)

Legend: ✅ verified · 📦 from the provider's official SDK types (npm, inspected 2026-11-17) · ⚠ to verify in the M0 spike.
This environment had **no access to provider APIs or docs** (only the npm registry), so live behaviour is verified in M0.

| Aspect | Sarvam | Groq | Gemini |
|---|---|---|---|
| Endpoint | `https://api.sarvam.ai/v1/chat/completions` ✅ (in use) | `https://api.groq.com/openai/v1/chat/completions` 📦 | OpenAI-compatible: `https://generativelanguage.googleapis.com/v1beta/openai/chat/completions` ⚠. Native API base `…/v1beta` 📦 |
| Auth header | `api-subscription-key: <key>` ✅ | `Authorization: Bearer <key>` 📦 | `Authorization: Bearer <key>` on the compatible endpoint ⚠ (native API: `x-goog-api-key` 📦) |
| Chat models (candidates) | `sarvam-105b` ✅ (in use). The SDK also lists `sarvam-105b-conversations` 📦, tuned for voice dialogue, so not a candidate | `openai/gpt-oss-120b`, `openai/gpt-oss-20b`, `llama-3.3-70b-versatile`, `moonshotai/kimi-k2-instruct-0905`, `qwen/qwen3.6-27b` 📦 | `gemini-2.5-flash`, `gemini-2.5-pro`, `gemini-2.5-flash-lite` 📦. Newer IDs such as `gemini-3.5-flash` are also in Google's SDK list 📦, GA status ⚠ |
| Turning reasoning off | `reasoning_effort: null` ✅ | `reasoning_effort: "none"` on models that support it, otherwise leave it out 📦 (which models support which values ⚠) | `reasoning_effort` on the compatible endpoint ⚠. Some Pro models can't turn thinking off ⚠ |
| Where reasoning text arrives | `delta.reasoning_content` ✅ | `delta.reasoning` when `reasoning_format: "parsed"` 📦 | ⚠ |
| Forcing one tool | `tool_choice: {type: "function", function: {name}}` ✅ | same shape 📦 | ⚠. **Fallback:** `tool_choice: "required"`. Forced calls send **only one tool**, so "required" means the same thing |
| Parallel tool calls (chat) | ✅ (2 calls in one response, Phase 1 spike) | `parallel_tool_calls` parameter 📦 | ⚠ |
| Tool JSON Schema | accepts today's schemas ✅ | ⚠ (strictness varies by model) | The native API takes full JSON Schema (`parametersJsonSchema`) 📦. Google's SDK rewrites `const` → `enum` for *response* schemas 📦. The compatible endpoint ⚠ |
| How the stream arrives *(verified by the team with real keys, review 5)* | incremental chunks ✅ | **the whole answer in one chunk** ✅ (so chat replies appear at once, not word by word) | **incremental chunks** ✅ |
| Token usage in the stream | final chunk with `usage` ✅ (recording) | `x_groq` field on chunks 📦 | ⚠ |
| Output cap we use | 4096 ✅ (Starter plan) | per model ⚠ | per model ⚠ |
| Rate limits | 40 req/min on `sarvam-105b` ✅ | per model: requests/min **and tokens/min** ⚠ | per model and tier ⚠ |
| Data handling | India-based provider ⚠ | US ⚠ | **Free-tier data may be used to improve Google products** ⚠ (so no free-tier key in production) |

### 4.1 The profile (sketch)

```ts
// services/ai/providers/profiles.ts — plain data plus small pure functions; no classes.
export type ProviderId = "sarvam" | "groq" | "gemini";

export type ProviderProfile = {
  id: ProviderId;
  label: string;                       // "Groq"
  url: string;
  envKey: "SARVAM_API_KEY" | "GROQ_API_KEY" | "GEMINI_API_KEY";
  authHeaders: (key: string) => Record<string, string>;
  /** How "off" / "low" reasoning is written for this provider and model, or null to leave the field out. */
  reasoning: (model: CatalogModel, effort: "off" | "low") => Record<string, unknown> | null;
  /** `named` = tool_choice names the tool; `required` = only one tool is sent, so "required" forces it. */
  forcedToolChoice: "named" | "required";
  /** Only the rewrites the M0 contract suite proves necessary (e.g. const → enum). Identity by default. */
  toolSchema: (parameters: Record<string, unknown>) => Record<string, unknown>;
};
```

```ts
// services/ai/providers/client.ts — today's streamCompletion, with `model` added.
export async function* streamCompletion(options: StreamCompletionOptions & { model: CatalogModel }) {
  if (getAiMode() === "mock") { yield* readChatChunks(mockResponseBody(/* same as today */)); return; }
  const profile = PROFILES[options.model.provider];
  const body = buildRequestBody(profile, options);        // model id, tools (rewritten), tool_choice, reasoning, max_tokens
  const response = await requestWithRetry(profile, body, options.signal, options.retryDelayMs);
  yield* readChatChunks(response.body, profile);            // tolerant parser, see §4.2
}
```

### 4.2 Parser changes (`features/ai/utils/sarvam-stream.ts` → `chat-stream.ts`)

- Reasoning: accept `reasoning_content` **or** `reasoning`. It is still only turned into the "Thinking" status and
  never forwarded.
- Tool-call fragments without `index`: take the position in the array. A call that arrives whole in one chunk
  (some compatibility layers do this) is simply a fragment with all fields.
- Usage: read `usage` from the last chunk, or from `x_groq.usage` (📦), into the step dump.
- Unknown extra fields are still ignored. A malformed chunk still throws.

### 4.3 Errors

`SarvamError` becomes `AiProviderError { kind, provider, status }`. The kinds stay the same, so `describeAiFailure`
and the UI don't change, except that messages can now name the provider ("Groq is busy right now").
Provider error bodies stay in server logs only, as today.

---

## 5. Model catalog, recommendation and routing

### 5.1 Catalog

```ts
// services/ai/providers/catalog.ts (checked in; changed only by PR)
export const MODELS = [
  { key: "sarvam:sarvam-105b", provider: "sarvam", modelId: "sarvam-105b", label: "Sarvam 105B",
    status: "ga", contextTokens: 128_000, maxOutputTokens: 4096, tags: ["Indian languages"],
    tasks: ["outline", "slides", "chat", "judge"] },
  { key: "groq:openai/gpt-oss-120b", provider: "groq", /* … */ },
  { key: "gemini:gemini-2.5-flash",  provider: "gemini", /* … */ },
  // …
] as const satisfies readonly CatalogModel[];

/** Written by `npm run eval:recommend` from a release-tier scorecard, reviewed in a PR (decision D20). */
export const RECOMMENDED = {
  outline: "…", slides: "…", chat: "…", judge: "…",
  evidence: { evalRunId: "…", date: "…" },
} as const;
```

Rules:
- **Pinned versions only.** No `-latest` aliases: an alias can change behaviour under a recommendation that
  was measured on a different model.
- **Only GA models can be Recommended.** Preview models can be listed as *Preview* and chosen by hand.
- **Offered per task.** A model is shown for a task only if it passes that task's blocking cases and reliability
  gate in the latest release-tier eval ([08 §3.4](08-evaluation-pipeline.md#34-from-scores-to-a-recommendation)).
  A model can be offered for slides but not for chat edits.
- A model is **available** only when its provider's key is set. `GET /api/ai/models` returns the catalog,
  availability and recommendations, never keys.
- **Retired models:** a deck or user default that points to a removed model falls back to **Auto**, with a notice.

### 5.2 What the user selects

| Setting | Where | Default |
|---|---|---|
| **Model for this presentation** | Home composer, storyboard footer, chat composer (mocks P2-01, P2-07 state 1, P2-02) | **Auto (recommended)** |
| **My default model**, optionally **per task** (outline · slides · chat) | Settings → AI models (mock P2-04) | Auto |
| Provider allow-list | Environment, later an admin setting | All providers with a key |

"Auto" shows which model it will use ("Auto · GPT-OSS 120B"), so the user always knows what they're getting. The
**Recommended** badge marks the eval winner for that task. Picking that model by hand gives the same result today,
but a pinned model **doesn't follow future recommendation changes and doesn't fall back** when its provider is busy
(§5.3). Model names in the mocks are examples; the real recommendations come from the first release-tier scorecard.

### 5.3 Fallback (decision D19)

| Selection | Provider is rate limited or unavailable after retries |
|---|---|
| **Auto** | Switch to the next model in the task's ranking **for the rest of the run** (all later slides use it too, so the voice stays consistent). Activity shows "Switched to Gemini 2.5 Flash: Groq was busy" |
| **A specific model** | **No silent switch.** The error offers "Try again" and "Use Gemini 2.5 Flash for this request" |
| Request **rejected** (400/401/403) | Never falls back. It's a configuration bug, so it's logged and shown as today |

---

## 6. Limits, cost and privacy

- **Tokens per minute.** Each chat round sends ~4K tokens of tool schema plus the deck. On providers with small
  per-minute token limits, one user's 4-round chat turn can use a large share of a minute's budget.
  **Mitigations:** measure real limits in M0; keep the existing retry with backoff; in a later phase, send only the
  chat tools a round needs.
- **Cost.** The catalog stores price per million input/output tokens (from provider pricing pages at M0, ⚠).
  Step dumps store usage, so cost per run can be calculated. Eval reports show cost per deck.
- **Quotas.** There is **no per-user quota yet**: Phase 1 planned one (Q9: 10 generations and 100 chat turns a
  day) but moved it to the backlog. P2-M7 adds it, counting runs for all providers together, with quality checks
  included.
- **Privacy and data location.** The picker and settings show where each provider processes data. **Production
  keys must be paid-tier** for providers whose free tier may use data for training (Gemini ⚠). An org can restrict
  providers with the allow-list (decision D27).

---

## 7. Security

- Keys are read on the server only (`lib/env.ts`, now with one optional key per provider). A **missing key
  disables that provider**; it doesn't break the app.
- The model the browser sends is only a **catalog key** (`gemini:gemini-2.5-flash`), validated with
  `z.enum(MODEL_KEYS)`. The server never calls a URL or model id that comes from the browser.
- Mock mode is still refused in production. The "Mock AI" badge also shows in the model picker.
- Model output is still untrusted: zod validation, `applyOperation` and revision checks apply whatever the provider.
- The eval harness uses **separate keys with spend caps** (decision D24), never production keys.

---

## 8. What changes in the code (for the milestones in 06)

| File / folder | Change | Milestone |
|---|---|---|
| `services/ai/api/sarvam-client.ts` → `services/ai/providers/client.ts` | `model` argument, profile lookup, `AiProviderError` | P2-M1 |
| `services/ai/providers/profiles.ts`, `catalog.ts` | New: 3 profiles, catalog, `RECOMMENDED` | P2-M1 / P2-M2 |
| `features/ai/utils/sarvam-stream.ts` → `chat-stream.ts` | Tolerant parsing and usage (§4.2) | P2-M2 |
| `services/ai/agents/*` | Take `model`. Log `provider`, `model`, usage and latency with each step | P2-M1 |
| `lib/env.ts`, `.env.example` | `GROQ_API_KEY`, `GEMINI_API_KEY` (optional), `AI_DEFAULT_MODEL` | P2-M2 |
| `services/ai/mock/*` | Answers for any model key | P2-M1 |
| `testing/recordings/{groq,gemini}-*.sse`, `testing/msw/*` | Recordings from the M0 spike; provider contract tests | P2-M0 / P2-M2 |
| `features/quality/*`, `services/ai/agents/quality-judge.ts` | Quality analyser: report schema and rules (pure, so they also run in the browser) + the judge agent ([08](08-evaluation-pipeline.md)) | P2-M3 |
| `evals/*`, `vitest.eval.config.mts` | Eval cases, runner and scorecard ([08](08-evaluation-pipeline.md)) | P2-M4 |
| `app/api/ai/models/route.ts`, `features/ai/components/ModelPicker.tsx` | Catalog API and picker | P2-M5 |
| `services/db/schema.ts` + migration `0004_*` | `ai_runs.model_key` / `provider` / `model_selection` / `fallback_model_key`, `user_settings`, `quality_reports`, `eval_runs`, `eval_results`; tested proposal in [`sql/phase-2/`](sql/) | P2-M1, M3, M4, M5 |
