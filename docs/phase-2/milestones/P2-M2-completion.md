# Phase 2 · M2 — Model selection through the API: completion report

Status: **✅ complete, ready for review** · Branch: `phase-2` · Plan: [06 §4.1 M2](../06-phase-2-plan.md#m2--model-selection-through-the-api-35-min)
Time box: 35 min · Actual: **≈ 10 min** by the sandbox clock (19:52:54 → 20:03 UTC, including the review-4 plan update
and this report). The work is now about **78 min ahead** of plan, so the stretch goal (saving the chosen model to the
account) is likely to fit.

Review 4 decisions recorded in the plan before starting: Gemini judges evaluations, Groq `openai/gpt-oss-120b` judges
Gemini's outputs (no model is ever judged by its own provider), `openai/gpt-oss-120b` is also evaluated, and the team
validated the Groq and Gemini keys manually. No decisions are pending.

## Checkpoint B

| Criterion (from plan) | Result | Evidence |
|---|---|---|
| Route tests run outline, generate and chat against **each provider's mocked handler** | ✅ | `app/api/ai/__tests__/model-selection.test.ts`: 9 tests (3 routes × Sarvam, Groq, Gemini), each checking the model id sent and the dummy key in the provider's auth header |
| An unconfigured model is rejected | ✅ | 400 with a clear message and **no provider call** for a model that isn't offered, an unknown provider, a malformed key, and a provider without a key |
| *Plus:* sticky fallback with a warning | ✅ | Gemini 3.8 answers 429 three times; both slides are then written by 3.7, and exactly one warning is streamed: "Gemini 3.8 Flash has used up its quota. This run continues with Gemini 3.7 Flash (Gemini)." |
| *Plus:* `GET /api/ai/models` | ✅ | Lists the offered models with labels, availability and the default; a provider without a key shows `missingKey`; no key values and no fallback models in the response; 401 without a session (real guard) |
| *Plus:* the model in the run log | ✅ | Unit test (the model read when a step ends, so a fallback is recorded) and a DB test: the run's request and every step's dump carry `groq:openai/gpt-oss-120b` and read back as valid |
| Gates | ✅ | `npm test` **63 files / 353 tests** (334 + 19 new) · `npm run test:db` **49 / 49** (48 + 1 new) · typecheck 0 · lint 0 |

The Groq and Gemini mocks stream in each provider's own shape (Groq: reasoning in `delta.reasoning`, usage in
`x_groq`; Gemini: each tool call whole, without `index`), so the route tests exercise the tolerant parser from M1.

## What changed

| File | Change |
|---|---|
| `features/ai/utils/stream-protocol.ts` | Optional `model` ("provider:model", ≤ 120 chars) in the outline, generate and chat request bodies. Without it the server's default is used, so existing clients work unchanged |
| `services/ai/providers/models.ts` | **New.** `resolveRequestModel` (400 for a model that isn't offered or set up, 500 without details for an invalid server configuration), `describeModels` for the chooser, `modelLabel` ("Gemini 3.8 Flash", "GPT-OSS 120B"), and the switch warning text |
| `services/ai/providers/client.ts` | `modelSession`: the run's model; a fallback switch sticks for the rest of the run |
| `services/ai/agents/*` | The outline, slide and chat agents, and `requestToolInput`, take the run's `model` session and pass it to the client |
| `app/api/ai/{outline,generate,chat}/route.ts` | Resolve the model first; streamed routes send the switch as a `warning` event; the chat run log stores the model key |
| `app/api/ai/models/route.ts` | **New.** `GET /api/ai/models` for signed-in users |
| `services/ai/steps.ts`, `services/db/documents.ts` | Every step's dump records the model that answered (`model.name`; the existing optional field, limit raised from 64 to 120 characters for `provider:model` keys). No migration |
| `testing/msw/providers.ts` | **New.** `mockProviderRounds(provider, …)` and per-provider SSE builders; rounds can be HTTP statuses (e.g. 429) |

## Notes for the next milestones

- **M3:** the editor's generation view ignores `warning` events today (chat already shows them). M3 shows the
  quota-switch warning during generation, next to the chooser work.
- **Outline drafts:** a quota switch while drafting an outline is logged on the server and recorded in the step, but
  the browser isn't told: the outline route answers with JSON, not a stream. That's acceptable for one call.

## Next: M3 · Model chooser on the PPT screens (40 min)

`ModelPicker` in the prompt form (Home and the editor's generator) and a compact one in chat, loaded from
`GET /api/ai/models`; the choice is remembered in the browser and sent with every AI request; *Default* and
*Not configured* states; a link to the evaluation dashboard; the quota-switch warning in the generation view.
Checkpoint C: choosing Gemini on Home sends the Gemini model with the outline and every slide request.
