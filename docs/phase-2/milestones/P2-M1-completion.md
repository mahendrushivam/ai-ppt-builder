# Phase 2 · M1 — Provider layer & configuration: completion report

Status: **✅ complete, ready for review** · Branch: `phase-2` · Plan: [06 §4.1 M1](../06-phase-2-plan.md#m1--provider-layer--configuration-55-min)
Time box: 55 min · Actual: **≈ 12 min** by the sandbox clock (19:31:37 → 19:43 UTC, including this report). Together with
M0, the work is now about **53 min ahead** of plan.

Review 3 decisions applied here: Groq `openai/gpt-oss-120b`, Gemini `gemini-3.8-flash` with same-provider fallback to
`gemini-3.7-flash` → `gemini-3.5-flash` when the quota is exhausted, and mocked providers with dummy keys from the env
file for testing.

## Checkpoint A

| Criterion (from plan) | Result | Evidence |
|---|---|---|
| All existing tests pass **unchanged** | ✅ | **308 / 308**. No assertion changed. Four test files changed only because modules moved: 3 agent tests (one import line each) and the parser test (renamed with its module, `readSarvamChunks` → `readChatChunks`) |
| New tests: configuration parsing | ✅ | `services/ai/providers/__tests__/config.test.ts`, 10 tests |
| New tests: each profile's request (URL, auth header, reasoning, forced tool) | ✅ | `client.test.ts`, 10 tests: Sarvam request **unchanged** from Phase 1; Groq gpt-oss; Groq non-reasoning model; Gemini 3.8 / 3.5; missing key; fallback ×4; mock mode |
| New tests: the parser | ✅ | `chat-stream-providers.test.ts`, 4 tests: Groq `reasoning` + `x_groq` usage, whole tool calls without `index`, fragments without id, Sarvam usage |
| Mock answers any model | ✅ | Mock mode ignores the model and never calls a provider (`client.test.ts`, "mock mode") |
| *Extra:* provider-named errors | ✅ | `errors.test.ts`, 2 tests |
| Gates | ✅ | `npm test` **61 files / 334 tests** (308 + 26 new) · `npm run test:db` **48 / 48** · typecheck 0 · lint 0 · build ✅ |

**The tests catch real mistakes:** changing Gemini's forced tool choice back to a named tool, or turning the fallback
off by default, fails 3 of the new tests (checked by breaking the code and restoring it).

## What changed

| File | Change |
|---|---|
| `services/ai/providers/config.ts` | **New.** Reads `<PROVIDER>_API_KEY`, `<PROVIDER>_MODELS`, `<PROVIDER>_FALLBACK_MODELS` and `AI_DEFAULT_MODEL` with zod on every call; defaults from review 3; model keys `provider:model`; clear errors naming the variable; `isAvailable`, `fallbackModels`, `parseModelKey` |
| `services/ai/providers/profiles.ts` | **New.** Plain-data profiles. **Sarvam** as before. **Groq**: `Bearer` key; gpt-oss always `reasoning_effort: "low"` (it can't turn reasoning off) with 8192 output tokens; qwen3 `none`; other models no reasoning field. **Gemini**: `Bearer` key, OpenAI-compatible endpoint, forced tool via `"required"`, the lowest thinking level the model allows (`low` for 3.7/3.8 Flash, `minimal` for 3.5/3.6), 8192 output tokens |
| `services/ai/providers/client.ts` | **New**, replacing `services/ai/api/sarvam-client.ts` (deleted). Same retry and abort behaviour, plus an optional `model` (default `AI_DEFAULT_MODEL`), the profile lookup, `AiProviderError { kind, status, provider }`, and **fallback**: a request still rate limited after retries moves to the next fallback model of the same provider and calls `onModelSwitch`. `allowFallback: false` (for evals) turns it off. Other errors never switch models |
| `features/ai/utils/chat-stream.ts` | Renamed from `sarvam-stream.ts`. Accepts `delta.reasoning`, tool-call fragments without `index`, and usage from `usage` or `x_groq.usage` (`collectCompletion` now returns `usage`) |
| `services/ai/agents/errors.ts` | Messages name the provider: "Groq is busy right now. Wait a moment and try again." (was "The AI is busy…") |
| Agents, tools, mock model | Imports and type names only (`SarvamMessage` → `ChatMessage`, `SarvamTool` → `ChatTool`); the chat agent's Thinking status also reacts to `delta.reasoning` |
| `lib/env.ts` | `getServerEnv` removed: key handling moved to `providers/config.ts` |
| `.env.test`, `vitest.config.mts` | Dummy keys `test-sarvam-key`, `test-groq-key`, `test-gemini-key`, loaded into unit tests from `.env.test` only (never `.env.local`, which holds real keys) |
| `testing/msw/sarvam.ts` | Exports `SARVAM_CHAT_URL` from the Sarvam profile |

## Behaviour for you

- **With only `SARVAM_API_KEY` set, the app sends exactly the same Sarvam requests as before** (the test checks the
  header, model, tool choice, `reasoning_effort: null` and `max_tokens: 4096`).
- **One visible difference:** error messages name the provider ("Sarvam is busy right now…").
- Nothing chooses Groq or Gemini yet: that starts in M2 (requests carry a model) and M3 (the chooser). Until then you
  can only reach them by setting `AI_DEFAULT_MODEL`, e.g. `AI_DEFAULT_MODEL=groq:openai/gpt-oss-120b`.

## Not verified yet (your live check)

The Groq and Gemini request details come from their official SDK types, not from live calls: the
`generativelanguage.googleapis.com/v1beta/openai/` endpoint and `reasoning_effort` values on Gemini, and whether
`gemini-3.8-flash` and its fallbacks are available on your key. A wrong value shows up on the first live request as
"Gemini couldn't process this request." with the provider's reason in the server log.

## Next: M2 · Model selection through the API (35 min)

Optional `model` in the outline, generate and chat requests, validated on the server (400 for an unconfigured model);
the agents pass it to the client; the fallback becomes sticky for the rest of a run, with a warning to the user;
`GET /api/ai/models`; the model in each step's log; MSW handlers for Groq and Gemini. Checkpoint B: route tests run
outline, generate and chat against each provider's mocked handler and reject an unconfigured model.
