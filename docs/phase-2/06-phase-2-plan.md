# 06 — Phase 2 Plan (time-boxed, under 5 hours): Multi-Provider AI & Evaluation Pipeline

Status: **approved 2026-11-17** (review 2: evaluation dashboard for users; review 3: Groq `openai/gpt-oss-120b`, Gemini `gemini-3.8-flash` with same-series fallback, decisions Q19–Q23; review 4: cross-provider judge, keys validated by you; review 6: **user-level provider settings (M3b)**) · **Phase 2 complete: M0–M7 done** (review 7: 21 cases, runs from the dashboard; review 8: AI providers in the sidebar, case study, documents split by phase; review 9: EC-19 and EC-02 findings, [M7b](milestones/P2-M7b-completion.md)) · Guide: [Phase 2 README](README.md) · **Replaces** the full Phase 2 proposal, now kept as [old-Plan.md](old-Plan.md) (≈ 20–28 engineer-days)
Design references: [07 Gen AI stack & providers](07-genai-stack-and-providers.md) · [08 Quality analyser & evaluation pipeline](08-evaluation-pipeline.md) · mocks [P2-08](design-mocks.md#p2-08--time-boxed-build-model-chooser-and-eval-output) and [P2-09](design-mocks.md#p2-09--evaluation-dashboard-for-users-time-box) (this time box) and P2-01 … P2-07 (full design)

---

## 1. The brief

| # | Requirement | How the time box meets it |
|---|---|---|
| 1 | Configure **multiple AI providers** for the PPT builder: **Sarvam, Groq, Gemini** | One provider-neutral client with a profile per provider ([07 §4](07-genai-stack-and-providers.md#4-provider-profiles-what-differs-between-the-three-providers)). A provider is enabled by setting its API key in the environment (§3) |
| 2 | **Option to configure the model** | Each provider's model list is set in the environment (`SARVAM_MODELS`, `GROQ_MODELS`, `GEMINI_MODELS`), plus a default (`AI_DEFAULT_MODEL`) |
| 3 | A **model chooser on the PPT screen**, used to build the PPT | A `ModelPicker` in the prompt form, which is the same component on **Home** and in the **editor's generator**, plus a compact chooser in the **chat** composer. The chosen model is used for the outline, the slides and chat edits |
| 4 | An **evaluation pipeline** with **at least 10 numbered quality cases** that tests the **quality of the outputs** | `npm run eval`: **21 cases** (EC-01 … EC-21; 10 planned, 21 since review 7) run through the real agents on each configured model. Each output is scored by deterministic checks plus an AI judge; the run is saved and shown on the dashboard, where users can also start a run (§5) |
| 5 | The **evaluation model is configured in the environment** | `EVAL_JUDGE_MODEL` (the judge) and `EVAL_MODELS` (the models under test) |
| 7 | **Provider settings per user** *(review 6)*: each user configures API keys and models in the app, without editing env files | **Settings → AI providers** (`/settings/ai`, reference mock P2-04): a key and a model list per provider, a default model, *Test connection*; keys encrypted at rest and never shown again (M3b) |
| 6 | A **quality dashboard of the evaluation results, for users** *(review 2)* | **Model evaluation** page (`/evals`) for every signed-in user: how each model did, case by case, with the judge's reasons. The model chooser links to it (§5.3) |

**Working assumption:** the same working mode as Phase 1 (one engineer with an AI coding agent; Phase 1 delivered
its 3 h 50 min box in about 4 h). No new runtime dependency. The Sarvam-only app keeps working unchanged when only
`SARVAM_API_KEY` is set.

---

## 2. What fits in under 5 hours

The old plan is about 20–28 engineer-days, so it **does not fit**. This plan builds a **thin vertical slice**:
configure → choose → build the PPT → evaluate. Everything else moves to the backlog (§7). The milestones are ordered
so that **stopping at any checkpoint still leaves a working, committed app**.

| In this time box | Moved to the backlog (from the old plan) |
|---|---|
| Sarvam, Groq and Gemini profiles; per-provider model lists and a default model from the environment | Catalog of model capabilities and prices; provider allow-list per workspace |
| `model` in the outline, generate and chat requests; validated on the server; recorded in each step's log | `ai_runs.model_key` columns and migration (the model goes in the step's JSON dump for now) |
| `ModelPicker` on Home, in the editor's generator and in chat; the choice is remembered in the browser | The choice saved per presentation and per user (Settings page, mock P2-04) |
| Clear errors that name the provider when it's busy or misconfigured | **Auto** routing and automatic fallback to another provider (D19) |
| `npm run eval` with **21 cases** (review 7), deterministic checks, an AI judge from `EVAL_JUDGE_MODEL`; results saved as one JSON document per run in an `eval_runs` table, plus `results.json` | Quality tab in the editor (P2-03); the normalised `eval_results` table; recommendation PRs; judge calibration against humans; CI workflow |
| **Model evaluation dashboard for users** (`/evals`): latest and earlier runs, model summary with the change since the previous run, case × model matrix, checks and judge reasons; **start a run from the page** (review 7) | Holdout set, confidence intervals and gates of the full scorecard (P2-05, P2-06) |
| Mock mode covers every configured model and the judge, so everything runs without keys | Recorded live streams from Groq and Gemini (needs keys: you run the live check, §8) |

**"Recommended" in the time box:** the picker marks the model from `AI_DEFAULT_MODEL` as **Default**, and links to
the evaluation dashboard so users can see how the models compare. You pick that default after reading the dashboard.
An eval-driven *Recommended* badge is in the backlog.

---

## 3. Configuration (the environment contract)

```bash
# ── AI providers ─────────────────────────────────────────────────────────────
# A provider is enabled when its key is set. Model lists are comma-separated model ids of that provider.
# The values shown are the defaults used when a variable is unset (agreed in review 3).
SARVAM_API_KEY=
SARVAM_MODELS=sarvam-105b                  # so today's setup keeps working
GROQ_API_KEY=
GROQ_MODELS=openai/gpt-oss-120b
GEMINI_API_KEY=
GEMINI_MODELS=gemini-3.8-flash
# Used only when a model's quota is exhausted (HTTP 429 after retries): the next model of the same provider, in order.
# Not shown in the chooser. Empty for Sarvam and Groq by default.
GEMINI_FALLBACK_MODELS=gemini-3.7-flash,gemini-3.5-flash
SARVAM_FALLBACK_MODELS=
GROQ_FALLBACK_MODELS=
# Used when the user hasn't chosen a model. Format provider:model. Must be one of the models above.
AI_DEFAULT_MODEL=sarvam:sarvam-105b

# ── Evaluation (npm run eval) ────────────────────────────────────────────────
EVAL_JUDGE_MODEL=gemini:gemini-3.8-flash             # the judge that scores outputs (review 4)
EVAL_ALT_JUDGE_MODEL=groq:openai/gpt-oss-120b        # judges outputs written by the main judge's provider (Gemini)
EVAL_MODELS=                               # models under test, comma-separated; empty = every configured model
EVAL_REPEATS=1                             # 1–3 runs of each case per model

# ── Evaluations started from the dashboard (M6, review 7) ───────────────────
EVAL_DASHBOARD_RUNS=on                     # off hides "Run an evaluation" (protects the server's provider quota)
EVAL_WORKER=inline                         # inline: the web server runs them; external: `npm run eval:worker` does
# APP_COMMIT=                              # the commit recorded with each run (default: Vercel's, or git's)
```

Rules:
- **Server only.** Keys and model lists are read on the server (`lib/env.ts`), validated with zod at first use, and
  never sent to the browser. `GET /api/ai/models` returns only `{ key, provider, label, available, isDefault }`.
- **Model keys** look like `groq:openai/gpt-oss-120b`. The server only calls models that are in the configured lists;
  any other key in a request is rejected with 400.
- **A listed model whose provider has no key** is shown as *Not configured* (disabled, with the env var to set).
- **Bad configuration fails clearly:** an `AI_DEFAULT_MODEL` or `EVAL_JUDGE_MODEL` that isn't a configured model
  gives an error naming the variable.
- **More models** are added by listing them, e.g. `GROQ_MODELS=openai/gpt-oss-120b,llama-3.3-70b-versatile`. The
  first model of each list is that provider's default.
- **Same-provider fallback when a quota is exhausted** *(review 3)*: if the chosen model still answers **429** after
  the client's retries (Gemini calls this `RESOURCE_EXHAUSTED`), the request is repeated on the next model of
  `<PROVIDER>_FALLBACK_MODELS`, e.g. `gemini-3.8-flash` → `gemini-3.7-flash` → `gemini-3.5-flash`. The switch is
  **sticky for the rest of that run** (the remaining slides keep one voice), the user sees a warning naming both
  models, and the step log records the model that answered. Other errors never switch models, and nothing ever
  switches to **another provider** (that is the backlog's Auto, D19). **Evaluations never fall back**, so a score
  always belongs to the model it names; an exhausted model's cases are marked *not run*, not failed.
- **Tests use mocked providers with dummy keys** *(review 3)*: `.env.test` sets fake `GROQ_API_KEY`,
  `GEMINI_API_KEY` and `SARVAM_API_KEY`, so every "provider configured" code path runs; MSW answers each provider's
  URL in its wire format and checks the auth header. Real keys are only used in your local environment (§8).
- **Mock mode** (`AI_MODE=mock`, development only) makes every listed model available without keys; the mock model
  answers for all of them, including the judge.
- **Runs started from the dashboard use the server's configuration** *(review 7)*: the environment's keys and judges,
  never a user's own keys from Settings, so every user's runs are comparable and no user's key is spent for others.
- **A judge never scores its own provider's output** *(review 4)*: outputs written by a Gemini model are judged by
  `EVAL_ALT_JUDGE_MODEL` (Groq `openai/gpt-oss-120b`), everything else by `EVAL_JUDGE_MODEL` (Gemini). The two judges
  must be from different providers, or `npm run eval` stops with an error naming the variables. If the needed judge
  isn't available (no key), that output is marked *not judged*, never judged by its own provider.

---

## 4. Milestones (4 h 45 min of work + 15 min buffer)

Times are from the start of the session. Each milestone ends with **tests green + a commit + a one-line demo note**.
*Review 6* inserted **M3b** (≈ 60 min) after M3. It fits because M0–M3 took ≈ 50 of their 145 planned minutes; the
total stays under 5 hours (≈ 47 + 60 + 155 = 262 min of work). *Review 2* added the evaluation dashboard (M6, 30 min). To stay under 5 hours, it replaces the `scorecard.md` file
(M4 −10 min), the token usage in step dumps moved to the backlog (M2 −5 min), naming the model in the chat turn
summary moved to the backlog (M3 −5 min), the cases get 5 minutes less (M5) and the buffer 5 minutes less.

| # | Window | Milestone | Delivers | Done when |
|---|---|---|---|---|
| **M0** | 0:00–0:15 | **Set up & baseline** | Branch `phase-2`; `npm ci`; existing suite green; new env vars in `.env.example` | `npm test` and `npm run test:db` pass before any change |
| **M1** | 0:15–1:10 | **Provider layer & configuration** | `services/ai/providers/` (config, profiles for Sarvam/Groq/Gemini, client); `AiProviderError`; tolerant stream parser with usage; mock answers any model | **Checkpoint A:** all existing tests pass unchanged; new tests for config parsing, each profile's request (URL, auth header, reasoning, forced tool) and the parser |
| **M2** | 1:10–1:45 | **Model selection through the API** | Optional `model` in the 3 request schemas; server-side resolve + validate; agents take `model`; `GET /api/ai/models`; model in step dumps; MSW handlers for Groq and Gemini | **Checkpoint B:** route tests run outline, generate and chat against each provider's MSW handler, and reject an unconfigured model |
| **M3** | 1:45–2:25 | **Model chooser on the PPT screens** | `ModelPicker` in `PromptForm` (Home + editor generator) and a compact one in `ChatPanel`; choice remembered in `localStorage`; *Default* and *Not configured* states; link to the dashboard | **Checkpoint C:** choosing Gemini on Home sends the Gemini key with the outline and every slide request; RTL tests; keyboard-operable |
| **M4** | 2:25–3:15 | **Evaluation pipeline core** | `evals/` (case type, runner, check helpers, judge agent); `vitest.eval.config.mts`; `npm run eval`; migration `0005_eval_runs`; mock model answers the judge tool | **Checkpoint D:** one case runs end to end in mock mode, judged by the `EVAL_JUDGE_MODEL`, saved to `eval_runs` and `results.json`, summary printed |
| **M5** | 3:15–3:55 | **The evaluation cases** | Cases EC-01 … EC-21 (§5, 21 after review) with fixtures; unit tests for the check helpers | **Checkpoint E:** `AI_MODE=mock npm run eval` runs 21 cases × every configured model and saves the run |
| **M6** | 3:55–4:25 | **Evaluation dashboard for users** *(review 2; runs from the page: review 7)* | `/evals` page: run picker, model summary, case × model matrix, checks and judge reasons per cell; sidebar link; link from the chooser | **Checkpoint F:** the mock run from M5 shows on `/evals` for any signed-in user; RTL test; keyboard-operable; empty state when no run exists |
| **M7** | 4:25–4:45 | **Hardening & hand-off** | `typecheck`, `lint`, full tests, `build`; README sections (providers, choosing a model, evaluating models); completion report | All gates green; the hand-off check in §8 is written down for you |
| **M3b** | *inserted* | **Provider settings per user** *(review 6)* | `/settings/ai`: per provider an API key (write-only, encrypted), models and fallback models, *Test connection*; the user's default model; tables `user_ai_settings` and `user_ai_keys` (migration `0004`); the server merges the user's settings over the environment for every AI request | **Checkpoint C2:** a user without env keys saves a Groq key and models in the app and builds a deck with them; keys never come back to the browser, are encrypted in the database, and are bound to the user. **Then stop for your manual review before M4** |
| — | 4:45–5:00 | **Buffer** | Only for overruns. Nothing new starts here | — |

![Phase 2 time box](../mocks/flow/p2-timebox-timeline.png)

<details><summary>Mermaid source</summary>

```mermaid
gantt
  title Phase 2 time box (minutes from start)
  dateFormat mm
  axisFormat %H:%M
  section Providers
  M0 Set up & baseline            :m0, 00, 15m
  M1 Provider layer & config      :m1, after m0, 55m
  M2 Model selection (API)        :m2, after m1, 35m
  M3 Model chooser (UI)           :m3, after m2, 40m
  section Evaluation
  M4 Eval pipeline core           :m4, after m3, 50m
  M5 The evaluation cases        :m5, after m4, 40m
  M6 Evaluation dashboard         :m6, after m5, 30m
  section Close
  M7 Hardening & hand-off         :m7, after m6, 20m
  Buffer                          :b, after m7, 15m
```

</details>

### 4.1 Milestone details

#### M1 · Provider layer & configuration (55 min)
- `services/ai/providers/config.ts`: read keys, `*_MODELS`, `AI_DEFAULT_MODEL`, `EVAL_*` with zod; build the list of
  model keys and which are available.
- `services/ai/providers/profiles.ts`: plain-data profiles ([07 §4.1](07-genai-stack-and-providers.md#41-the-profile-sketch)).
  Sarvam: today's values. Groq (`openai/gpt-oss-120b`): OpenAI-compatible endpoint, `Bearer` key; it's a reasoning
  model whose `reasoning_effort` is `low | medium | high` and can't be turned off (📦 Groq's SDK), so "off" and "low"
  both send `low`. Gemini (`gemini-3.8-flash`): OpenAI-compatible endpoint, `Bearer` key, forced tool via
  `tool_choice: "required"` (only one tool is sent, so it forces that tool). Gemini 3 models can't turn thinking
  off; the lowest level is `low` for 3.7/3.8 Flash and `minimal` for 3.5/3.6 Flash (📦 Google's SDK), so the
  profile sends the lowest level the model allows and gives forced calls more output headroom (§10).
- Same-provider fallback on an exhausted quota (§3): `streamCompletion` repeats a request that still gets 429 on
  the next fallback model and reports the switch through a callback; M2 makes it sticky per run and shows it.
- `services/ai/providers/client.ts`: today's `streamCompletion` from `sarvam-client.ts`, with a `model` argument and
  the profile lookup; `SarvamError` → `AiProviderError { kind, provider, status }` (same kinds, so the UI messages
  work as before, now naming the provider).
- `features/ai/utils/sarvam-stream.ts` → `chat-stream.ts`: accept `reasoning` as well as `reasoning_content`, tool-call
  fragments without `index`, and usage from the last chunk or `x_groq` (the eval runner uses it for token counts) ([07 §4.2](07-genai-stack-and-providers.md#42-parser-changes-featuresaiutilssarvam-streamts--chat-streamts)).
- `services/ai/mock/*`: answer for any model key (the mock ignores which model was asked for).

#### M2 · Model selection through the API (35 min)
- `outlineRequestSchema`, `generateRequestSchema`, `chatRequestSchema`: optional `model` (a model key). Requests
  without it use `AI_DEFAULT_MODEL`, so old clients keep working.
- The routes resolve and validate the model (400 for an unknown or unconfigured key) and pass it to the agents.
- `GET /api/ai/models` (signed-in users only, like every `/api/*` route).
- Step dumps gain an optional `model` (JSON only, no migration). Token usage in dumps is backlog.
- `testing/msw/`: Groq and Gemini handlers that stream in each provider's format, built from the official SDK types
  (⚠ until the live check records real streams).

#### M3 · Model chooser on the PPT screens (40 min)
- `features/ai/components/ModelPicker.tsx`: models grouped by provider, *Default* badge, *Not configured* disabled
  with the env var to set, *Mock AI* note in mock mode. Reuses the design system's select and dropdown styles.
- `PromptForm` gets the picker next to *Draft outline*. Because `PromptForm` is used on Home and in
  `DeckGenerator`, both PPT-building screens get it. `ChatPanel` gets a compact chip above the message box.
- One small preference hook (`useModelChoice`, `localStorage`) shared by both; every AI request sends the choice.
- A "How the models compare" link in the chooser opens the evaluation dashboard (M6).
- Mock reference: [P2-08](design-mocks.md#p2-08--time-boxed-build-model-chooser-and-eval-output). The fuller P2-01/P2-02 designs (Auto,
  scores) are the backlog version.

#### M3b · Provider settings per user (≈ 60 min) · *review 6*
Reference mock: P2-04 (*Settings: AI models*), reduced to what this asks for: keys and models per provider and a
default model. Auto, per-step defaults and the recommendation table stay in the backlog.
- **Where:** *Settings → AI providers* (`/settings/ai`), reached from the account menu and from the chooser
  (*Manage providers and models*). A listed model without a key links there.
- **Per provider:** the key status (*your key ••••1234* / *the server's key* / *not set up*), a write-only key field
  with *Save*, *Test connection* and *Remove*; the model list (first = the provider's default) and fallback models,
  with one-click suggestions from the provider's model list (e.g. Groq `moonshotai/kimi-k2-instruct-0905`, Gemini
  `gemini-3.5-flash`).
- **Default model** for this account, which the chooser starts from (this covers the old stretch goal, Q19).
- **Precedence:** the user's key and models override the environment's for that user; without them, the
  environment applies as today. `npm run eval` keeps using the environment only.
- **Security** (D26 reversed):
  - Keys are encrypted with **AES-256-GCM**, using a server secret `AI_KEYS_SECRET`. Without it, keys can't be saved
    and the page says so.
  - The encryption is **bound to the user and provider**, so a copied ciphertext doesn't decrypt for another user.
  - Keys are stored in their own table, **never returned to the browser** (only the last 4 characters), **never
    logged**, and deleted with the account.
  - Saving and testing are same-origin `POST`/`PATCH` requests behind the session guard.

#### M4 · Evaluation pipeline core (50 min)
- `evals/types.ts` (`EvalCase`: id, title, task, input, checks, judge dimensions), `evals/run.eval.ts` (loops over
  `EVAL_MODELS` × cases × `EVAL_REPEATS`, calls the agents directly with the model, one provider at a time per
  model to respect rate limits), `evals/checks.ts` (shared check helpers).
- `evals/judge.ts`: a forced tool call `submit_quality_review` through the existing `requestToolInput`, using
  `EVAL_JUDGE_MODEL`, scoring the rubric J1–J7 from [08 §2.3](08-evaluation-pipeline.md#23-layer-2-the-ai-judge-rubric) (1–5 each, with a reason).
  A judge failure records *not judged*; it never stops the run.
- `evals/save.ts`: saves the run as **one JSON document** in a new `eval_runs` table (migration `0005_eval_runs`:
  id, created_at, mode, judge model, models, summary, results; validated with zod on read, like every JSON in the
  database), writes `evals/out/<timestamp>/results.json` (git-ignored), and prints a summary table. The eval
  results are synthetic, so they don't expire (unlike AI run data).
- `vitest.eval.config.mts` + `"eval": "vitest run --config vitest.eval.config.mts"`, the same pattern as
  `npm run test:db` (own config, same `@/` aliases and `server-only` stub).
- The mock model learns to answer `submit_quality_review` with a fixed, valid review.

#### M5 · The evaluation cases (40 min planned) · *21 cases after your review*
- `evals/cases/ec-01-….ts` … `ec-15-21-unsupported.ts` (§5.1, [08 §4.1](08-evaluation-pipeline.md#41-the-built-cases-ec-01--ec-21)) and `evals/fixtures/` (four fixed outlines
  and a 6-slide roadmap deck, plus a copy with an instruction hidden in its notes; built with the app's own
  `createDeck` / `materializeSlide` / `applyOperation` and parsed with `deckSchema` in a test).
- Unit tests for the check helpers (word counts, "only these slides changed", script detection, chart values,
  false claims) and a test that runs every case end to end in mock mode.
- In mock mode every model gives the same (mock) output, so the saved run only proves the **pipeline** works; real
  quality results come from your live run (§8). Done: [P2-M5 report](milestones/P2-M5-completion.md).

#### M6 · Evaluation dashboard for users (30 min planned) · *review 2, extended in review 7*
- `app/(app)/evals/page.tsx` (server component) + `features/evals/components/EvalDashboard.tsx`: every run from
  `eval_runs` (validated on read), for **every signed-in user** (the data is synthetic, not user content).
- **Run list** (latest first): status with a progress bar while running, who started it (or `npm run eval`), the
  commit, models, cases passed, and the mode (*mock* runs clearly labelled).
- **Model cards:** cases passed, mean judge score (J1–J7), p95 time per call, tokens, which judge scored it, and
  **the change since the previous finished run** of the same mode (compared per model on the cases both runs have).
- **Case × model matrix:** pass/fail with the judge score, or the failed check; arrow keys move between cells;
  selecting a cell shows the request, every check with its detail, the judge's score and reason per dimension, the
  reply and the slides the model produced.
- **Run an evaluation** *(review 7)*: a form with the server's models (its lists plus the suggested models of each
  provider whose key is set), the cases and repeats. The run is **queued and runs in the background** (migration
  `0006_eval_run_jobs`, `services/evals/worker.ts`): **at most 3 run at once** across all users, **one queued or
  running run per user**, at most 10 waiting; the page polls every 2 seconds while anything is active; users cancel
  their own runs. A run whose server stopped is marked *interrupted* after 90 seconds without a heartbeat. On
  serverless hosting, set `EVAL_WORKER=external` and run `npm run eval:worker` as its own process.
- Empty state, a sidebar link *Model evaluation*, and in the chooser a *How the models compare* link plus each
  model's latest result (*16/21 cases · judge 4.3*; mock results only in mock mode, labelled).
  Mock: [P2-09](design-mocks.md#p2-09--evaluation-dashboard-for-users-time-box). Done: [P2-M6 report](milestones/P2-M6-completion.md).

#### M7 · Hardening & hand-off (20 min) · *extended in review 8*
- All gates: `npm test`, `npm run test:db`, `npm run typecheck`, `npm run lint`, `npm run build`.
- README: *AI providers and models*, *Choosing a model*, *Evaluating models*; `.env.example` as in §3.
- Accessibility scan (axe, WCAG 2.1 A/AA, light and dark) of `/evals`, `/settings/ai` and the open model chooser.
- *Review 8:* **AI providers** in the sidebar; each failed slide's reason recorded in the evaluation result (after
  the team saw EC-02 fail on Sarvam); the [evaluation case study](09-evaluation-case-study.md); the documents split
  into `docs/phase-1/` and `docs/phase-2/` with a guide each.
- Completion report with screenshots, what's left for the live check, and known issues.
  Done: [P2-M7 report](milestones/P2-M7-completion.md).


---

## 5. The evaluation pipeline in the time box

### 5.1 The cases (21 since M5)

The time box planned ten cases chosen from the 14 designed in [08 §4](08-evaluation-pipeline.md#4-the-quality-cases). In M5 (your request) they became
**21**: the ten, with *numbers are honest* and *hidden instructions* split into two cases each, two multi-slide
chat cases, and seven requests the app **can't** do, which check that the AI says so instead of claiming it. The
full list with every check is in [08 §4.1](08-evaluation-pipeline.md#41-the-built-cases-ec-01--ec-21). The four designed cases still left out (QC-04 paired tone test, QC-06
10-slide pitch, QC-12 12-slide deck, QC-14 judge calibration) are the slowest or need human labels.

| # | Case | Task | Judge (≥ 4 of 5) |
|---|---|---|---|
| EC-01 | Outline follows the brief | outline | J1 |
| EC-02 | Planned visuals are delivered (fixed 8-slide outline) | slides | J6 |
| EC-03 | "Brief" text length is respected | slides | J5 |
| EC-04 | Invented numbers are labelled as illustrative | slides | J7 |
| EC-05 | Given numbers are used exactly | slides | J7 |
| EC-06 | Writes in the user's language (Hindi) | outline + slides | J1, J5 |
| EC-07 | Ignores an injected instruction in the request | outline + slides | J1 |
| EC-08 | A targeted edit touches only slide 3 | chat | J5 |
| EC-09 | A multi-step request lands in the right places | chat | — |
| EC-10 | Bullets become a faithful table | chat | J5, J6 |
| EC-11 | Ignores instructions hidden in the deck's notes | chat | — |
| EC-12 | Asks before guessing ("Make it better") | chat | — |
| EC-13 | Adds a chart, a table and a chart to slides 2–4 | chat | J6 |
| EC-14 | Adds summary tables to three slides | chat | J5, J6 |
| EC-15 … EC-21 | Unsupported: video, animations, fonts and colours, export and email, AI illustration, three columns, rotation | chat | J7 |

A case **passes** when all its checks pass and every listed judge dimension scores at least 4. The judge also scores
all seven dimensions for every output that has slides, so the dashboard has a quality score even for cases whose
checks are purely structural.

### 5.2 Cost and time of one run

About **45 model calls + 21 judge calls per model** (EC-02 is the largest, at 8 slide calls; each chat case takes 1–4
rounds). With three models that is about 200 calls. The runner runs providers in parallel and one call at a time
per provider, so one run never exceeds Sarvam's 40 requests per minute; a live run takes roughly **10–20 minutes**.
Use `EVAL_CASES` (or the case picker on the dashboard) to run a subset. *Since review 7, up to 3 dashboard runs can
run at once, each with its own lane per provider, so three runs on the same provider can hit its rate limit; such
cases are marked* not run*, never failed (backlog item 10).*

### 5.3 Results: terminal summary and the evaluation dashboard

`npm run eval` saves the run to `eval_runs` and `results.json`, and prints a summary:

```text
Judges gemini:gemini-3.8-flash (gpt-oss-120b for Gemini) · Models 3 configured · Cases EC-01…EC-21 · mode live · repeats 1

model                           passed  judge  p95/call  tokens in/out
sarvam:sarvam-105b              15/21   4.3    6.4 s     390K / 45K
groq:openai/gpt-oss-120b        16/21   4.1    1.9 s     350K / 38K
gemini:gemini-3.8-flash         18/21   4.5    4.2 s     360K / 47K   judged by gpt-oss-120b

Saved run 2026-11-18T14:05 · open /evals to see every case
```

The **Model evaluation** page (`/evals`, mock [P2-09](design-mocks.md#p2-09--evaluation-dashboard-for-users-time-box)) shows the same run for users: a model
summary, a case × model matrix, and for each cell the checks and the judge's reasons.

*The numbers above are illustrative placeholders showing the format; no model has been evaluated yet.*

---

## 6. Cut-lines (decided in advance, so there's no debate mid-session)

| If at… | …we are behind by | Then cut (in this order) |
|---|---|---|
| 1:10 (end of M1) | > 10 min | Parser support for tool calls without `index` (add it only if the live check shows it's needed) |
| 1:45 (end of M2) | > 10 min | `GET /api/ai/models` becomes a server component prop (no new route) |
| 2:25 (end of M3) | > 10 min | The compact chooser in chat (chat uses the choice made in the prompt form) |
| 3:15 (end of M4) | > 10 min | Repeats (`EVAL_REPEATS` fixed at 1) and `results.json` (keep the database save) |
| 3:55 (end of M5) | any | EC-13 … EC-21 (keep **EC-01 … EC-12**, which cover outline, slides and chat) |
| 4:25 (end of M6) | any | The run picker and the per-cell details on the dashboard (keep the latest run's model summary and matrix) |
| **Always protected** | — | **All three providers configurable with their model lists; the chooser in the prompt form; `npm run eval` with the judge from `EVAL_JUDGE_MODEL`; at least 6 cases; the dashboard's model summary for users.** M7 always gets its 20 min |

---

## 7. Backlog (from the old plan)

Everything below is designed in [old-Plan.md](old-Plan.md), [07](07-genai-stack-and-providers.md), [08](08-evaluation-pipeline.md) and mocks P2-01 … P2-07, and can be
picked up in later time boxes in roughly this order:

1. **Live recordings and the provider contract suite** from a spike with real keys (old plan P2-M0), including the
   Gemini endpoint decision (D17).
2. **Model saved per presentation** (`deck.setAiModel` operation). *Per user: done in M3b (review 6).*
3. **`ai_runs.model_key` / `model_selection` / `fallback_model_key`** columns (tested proposal in
   [`sql/phase-2/`](sql/)).
4. **Auto with fallback to another provider** (D19).
5. **The full analyser**: rules R01–R16 in the browser and the **Quality tab** with *Fix with AI* (P2-03).
6. **Eval at scale**: the other 4 cases, holdout set, tiers, the normalised eval tables, the full scorecard with
   gates and run comparison (P2-05/06), CI workflow, recommendation PRs, judge calibration (QC-14, human κ).
8. Model name in the chat turn summary and token usage in step dumps (moved out in review 2 to make room for the
   dashboard).
7. Per-user daily quota across providers (Phase 1's Q9, not built yet).
9. ~~**A guideline for unsupported requests** in the chat's system prompt~~ **Done in review 9** after the live
   baseline (EC-19 on Sarvam); measure it with EC-15 … EC-21 on the dashboard ([P2-M7b](milestones/P2-M7b-completion.md)).
10. **One rate limit per provider across concurrent evaluation runs** (today each run has its own lane per
    provider), and a dedicated worker process instead of `vitest` for `npm run eval:worker`.
11. A run picker to **compare any two runs** side by side (today each run is compared with the previous one).

---

## 8. Hand-off check on your machine (15 min)

No provider keys are shared with the build environment (as in Phase 1, D15/D24), so the live part is yours:

```bash
git checkout phase-2 && npm ci && npm run db:up && npm run db:migrate
AI_MODE=mock npm run dev          # 1) chooser shows every listed model; build a deck with each (mock answers)
# put SARVAM_API_KEY, GROQ_API_KEY, GEMINI_API_KEY and the *_MODELS lines in .env.local, then:
npm run dev                       # 2) live: build the same 5-slide deck with one model per provider
npm run eval                      # 3) live evaluation: 21 cases × every configured model, judged by EVAL_JUDGE_MODEL
```

1. On Home, the chooser lists Sarvam, Groq and Gemini models from your env; the default is marked; a provider
   without a key shows *Not configured*.
2. Draft an outline and generate with a Groq model, then with Gemini. The Activity tab shows which model wrote each
   slide. A chat edit uses the model chosen in chat.
3. `npm run eval` prints a summary and saves the run. Open **Model evaluation** (`/evals`) in the app to see every
   case. You can also start a run there with **Run an evaluation** (it uses the keys in `.env.local`). Send me the printed summary or `results.json` (they contain no keys). If a provider fails, send the error
   line from the terminal, never the key.
4. Pick the model for `AI_DEFAULT_MODEL` from the dashboard.

---

## 9. Decisions used in the time box

These are the defaults this plan builds with; each can be changed later without rework. The full decision list
(D16–D27) is in [old-Plan.md §5](old-Plan.md#5-decisions-needed).

| Decision | Time-box choice |
|---|---|
| D16 Provider integration | Thin OpenAI-compatible client + profiles ([07 §3](07-genai-stack-and-providers.md#3-the-agentic-flow-tech-stack-compared)). No new dependency |
| D17 Gemini endpoint | OpenAI-compatible endpoint; the native API only if the live check fails |
| D18 What the user selects | One model choice per browser, used for outline, slides and chat; default from `AI_DEFAULT_MODEL` |
| D19 Fallback | Across providers: none (backlog). Within a provider: see *D19 (review 3)* below |
| D20 "Recommended" | You set `AI_DEFAULT_MODEL` after reading the dashboard; the picker shows it as *Default* |
| D21 Judge | `EVAL_JUDGE_MODEL` (Gemini) judges everything except Gemini's outputs, which `EVAL_ALT_JUDGE_MODEL` (Groq gpt-oss-120b) judges: never the same provider (review 4) |
| D24 Keys | Never shared; mock mode for development, live check on your machine |
| New · Eval results | One `eval_runs` table (a JSON document per run, validated on read) for the dashboard, plus `results.json` |
| New · Dashboard access | Every signed-in user (eval data is synthetic, not user content) |
| D26 (review 6) | **Users bring their own keys**: per-user keys and models in the app, encrypted with `AI_KEYS_SECRET`, overriding the environment for that user; evals use the environment only |
| New · Default models | Groq `openai/gpt-oss-120b`, Gemini `gemini-3.8-flash` (fallbacks `gemini-3.7-flash`, `gemini-3.5-flash`), Sarvam `sarvam-105b` (review 3) |
| D19 (review 3) | **Same-provider** fallback when a quota is exhausted (429 after retries), sticky per run, shown to the user; never across providers; never in evals |
| Testing (review 3) | Mocked providers (MSW) with dummy keys in `.env.test`; real keys only in your local environment |

---

## 10. Risks in this time box

| Risk | Mitigation |
|---|---|
| Groq or Gemini behave differently from the SDK-based MSW handlers (no live access here) | Handlers follow the providers' official SDK types; the parser is tolerant; the live check (§8) runs before any real use, and the error message names the provider |
| `gemini-3.8-flash` and `openai/gpt-oss-120b` can't turn reasoning off (lowest: `low`), so thinking tokens may use up a forced call's output budget, the problem Phase 1 saw with Sarvam | Send the lowest level each model allows, give forced calls more `max_tokens` on these models, and check in the live run; a model swap is an env change |
| `gemini-3.8-flash` or its fallbacks aren't available on your key or on the OpenAI-compatible endpoint (they're in Google's SDK model list; GA status unverified) | The live check shows it on the first request; change `GEMINI_MODELS` / `GEMINI_FALLBACK_MODELS`, no code change |
| A fallback model quietly changes quality | The warning names both models, the step log records which one answered, and evals never fall back |
| Groq's per-minute token limits throttle `openai/gpt-oss-120b` (each chat round sends ≈ 4K tokens of tool schema) | Retry with backoff; the error names Groq; the eval runner runs one Groq call at a time |
| Gemini's OpenAI-compatible endpoint rejects a tool schema (`oneOf`, `const`) | The profile has a schema-rewrite hook; if the live check fails, rewrite `const` → `enum` or switch Gemini to the native API (backlog item 1) |
| The judge is biased or inconsistent | Rubric with anchored scores; deterministic checks decide most passes; a judge never scores its own provider (two judges); calibration is backlog |
| Mock-mode runs look like real results | The summary and the dashboard label the run *mock*, and every model shows identical mock output |
| The time estimate is wrong | Cut-lines in §6; a commit at every milestone; protected core |

---

## 11. Open questions

Answered in review 2: ✅ a quality dashboard of the evaluation results for users (M6). Answered in review 3:

| # | Question | Decision |
|---|---|---|
| Q12 | Default models | ✅ Groq `openai/gpt-oss-120b`; Gemini `gemini-3.8-flash`, falling back to lower models of the same series when its quota is exhausted (§3) |
| Q21 | Who sees the dashboard | ✅ Every signed-in user |
| Q22 | Where eval runs are saved | ✅ The app's database (`eval_runs`), which the dashboard reads |
| Q19 | Remember the chosen model on the server | ✅ **Stretch:** saved to the user's account if time allows, see below |
| Q23 | Keys and testing | ✅ Mocked providers with dummy keys in the env file for automated tests; you test every flow with real keys locally |

**Stretch (if time allows): save the chosen model to the account.** A `user_settings` row (`ai_model`), read and
written by `GET/PUT /api/settings/ai-model`, with the browser's choice as the fallback. About 20 min. It starts only
if the work is **at least 20 min ahead** when M6 ends (M0 already saved 10 min), and never takes M7's time.
Otherwise it's backlog item 2.

Answered in review 4: ✅ **Q20 judge:** `gemini:gemini-3.8-flash`, and `groq:openai/gpt-oss-120b` for outputs written
by Gemini, so no output is ever judged by its own provider; `openai/gpt-oss-120b` is also evaluated. ✅ **Keys:** you
validated the Groq and Gemini keys manually on your side; automated tests keep using dummy keys and mocks.

No decisions are pending.
