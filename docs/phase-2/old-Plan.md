# Old plan (superseded) — Phase 2 Plan: Multi-Provider AI, Model Choice & Quality Evaluation

> **Superseded on 2026-11-17** by the time-boxed plan in [06-phase-2-plan.md](06-phase-2-plan.md) (under 5 hours). This
> is the full Phase 2 proposal (≈ 20–28 engineer-days), kept unchanged below for reference. Items it has that the
> time box doesn't are listed as the backlog in [06 §7](06-phase-2-plan.md#7-backlog-from-the-old-plan).

Status: **proposal for review** · Date: 2026-11-17 · Follows Phase 1 ([M7 hand-off](../phase-1/milestones/M7-completion.md))
Details: [07 Gen AI stack & providers](07-genai-stack-and-providers.md) · [08 Quality analyser & evaluation pipeline](08-evaluation-pipeline.md) · [Phase 2 mocks](design-mocks.md)

---

## 1. The brief for Phase 2

| # | Requirement | Where it's answered |
|---|---|---|
| 1 | **Multi-provider AI service**, supporting at least **Sarvam, Groq and Gemini** | 07 §3–§5 · milestones P2-M1, P2-M2 |
| 2 | **AI evaluation pipeline for the PPT quality analyser**, with **at least 10 numbered quality cases** | 08 (**14 cases, QC-01 … QC-14**) · milestones P2-M3, P2-M4 |
| 3 | **Users can select the recommended model** | 07 §5 · mocks P2-01, P2-02, P2-04 · milestone P2-M5 |
| 4 | A **milestone-based approach** | this document, §4 |
| 5 | **Design mocks** for the changes | [mocks/README.md](design-mocks.md): 7 screens + 3 diagrams, plus a [PDF](../mocks/Phase2-design-mocks.pdf) |
| 6 | The **tech stack for the Gen AI agentic flow** | 07 §1 (summary) and §3 (options compared) |

**How I read "PPT quality analyser".** The current code has no quality analyser (checked: nothing in `services/`,
`features/` or the docs scores a deck). I treat it as a **new capability with two uses**: a user-facing *Quality*
check in the editor, and the scoring engine of the evaluation pipeline. The pipeline uses it to compare models and
also tests the analyser itself. Please confirm (Q17). If you only meant an internal tool, P2-M6 drops out (−2 to 3 ed).

---

## 2. Scope

**In scope**
1. A provider-neutral AI client with profiles for **Sarvam, Groq and Gemini**, and a checked-in **model catalog** of
   pinned versions.
2. **Model selection**: *Auto (recommended)* by default, or a specific model per presentation, plus a user default.
   **Recommended** badges come from eval results. Auto falls back to another provider when one is busy.
3. **PPT quality analyser**: 16 deterministic rules + an AI judge with a 7-dimension rubric; a *Quality* tab with
   *Fix with AI*.
4. **Evaluation pipeline**: 14 numbered quality cases + a holdout set; replay (CI), smoke (nightly) and release
   tiers; a scorecard; a recommendation proposed as a PR; calibration of the analyser against seeded defects and
   human ratings.
5. Provider, model, token usage and latency in the **run log** and the **Activity** tab.

**Designed now, built later:** cost display per run to users, an admin screen for the allow-list, per-language
recommendations beyond the *Indian languages* tag.

**Out of scope:** users bringing their own API keys (D26), fine-tuning, AI image generation (D11), a fourth
provider, hosted LLM gateways (07 §3.1, option D).

---

## 3. Approach

- **Milestone-gated, like Phase 1.** Each milestone ends with tests green, a commit, a short demo note and a
  completion report in `milestones/`. Decisions are grouped by the milestone they block.
- **Verify before building.** Phase 1's plan started with spikes against the real Sarvam API (ImplementationPlan §0).
  Phase 2 does the same for Groq and Gemini in **P2-M0**. This environment had no access to provider APIs or docs, so
  every ⚠ item in 07 §4 is checked there.
- **Measure before recommending.** The *Recommended* badge comes from the release-tier scorecard, never from opinion.
  Until the first scorecard, **Sarvam 105B stays the default**, because it is the model the app uses today.
- **Keep the architecture.** Everything still goes through `DeckOperation → applyOperation`. Agents, tools, revision
  checks and the stream protocol don't change; only the client under them does.
- **Keep the quality bar.** Zod at every boundary, Vitest + RTL + MSW tests, no real API calls in tests, keyboard
  access and labels on all new UI, and the axe scan from M7.

---

## 4. Milestones

Estimates are in **engineer-days (ed)** for **one full-stack engineer**, with design time on the side (the Phase 1
assumption). The mocks for every screen are already done (P2-01 … P2-07).

| # | Milestone | Delivers | Mocks | Done when | Est. |
|---|---|---|---|---|---|
| **P2-M0** | **Verify & decide** | Spikes against Groq and Gemini (and Sarvam again) with the app's real tools; recorded SSE fixtures; facts table; model shortlist; decisions D16–D27 | — | Every ⚠ row in 07 §4 is ✅ or has a workaround; recordings are committed; decisions recorded here | 1.5–2 |
| **P2-M1** | **Provider layer (Sarvam only)** | `services/ai/providers/` (client, profiles, catalog); `AiProviderError`; `model` passed through the agents; `ai_runs.model_key` (+ `provider`, `model_selection`, `fallback_model_key`); usage and latency in step dumps; mock answers for any model | — | **No behaviour change**: all existing tests pass unchanged; new contract tests pass on the Sarvam recordings; live Sarvam smoke test unchanged | 2–3 |
| **P2-M2** | **Groq + Gemini** | Two profiles; tolerant stream parser; schema rewrites proven necessary in M0; `GROQ_API_KEY`, `GEMINI_API_KEY`; a provider without a key shows as *Not set up* | P2-07 (states) | Contract suite green on the recordings of **all 3 providers**; outline → generate → chat works live on each (your smoke test, D24) | 3–4 |
| **P2-M3** | **Quality analyser** | Rules R01–R16 (pure, unit-tested); judge `submit_quality_review` (forced tool call, cross-provider); `qualityReportSchema`; `POST /api/decks/:id/quality`; `quality_reports` table | — | Rules have a test each; the judge runs in mock and live mode; a failed judge falls back to a rules-only *Partial check* | 3–4 |
| **P2-M4** | **Evaluation pipeline** | Cases QC-01 … QC-14 + holdout; fixtures; `npm run eval` (replay/live), tiers; first CI workflow; `eval_runs` / `eval_results`; scorecard; `eval:recommend`; seeded-defect set; 30-deck human calibration | P2-05, P2-06 | **Replay tier gates CI.** First **release-tier scorecard** for ≥ 6 models × 14 cases × 3 repeats; analyser QC-14 recall ≥ 90%, κ ≥ 0.6; first recommendation PR | 4–6 |
| **P2-M5** | **Model selection UX** | `GET /api/ai/models`; `ModelPicker` in the Home composer, storyboard footer and chat composer; Settings → AI models; per-deck and user defaults; Auto routing + fallback; model shown in Activity | P2-01, P2-02, P2-04, P2-07 | A user can pick any available model or Auto; *Recommended* matches the catalog; the choice persists; fallback works (fault injection in mock mode); keyboard and screen-reader checked | 3–4 |
| **P2-M6** | **Quality check in the editor** | *Quality* tab: score, dimensions, issues per slide, out-of-date state, *Check again*, *Fix with AI*; automatic check after generation | P2-03 | The report matches the deck version; *Fix with AI* goes through the chat agent and revision checks; the check is never blocking | 2–3 |
| **P2-M7** | **Hardening & hand-off** | Per-user daily quota (planned in Phase 1 as Q9, not built yet) covering all providers, spend guard, axe scan (light/dark), README and `.env.example`, smoke test with 3 live keys, completion report | — | All gates green (test, test:db, typecheck, lint, build); smoke test passes on all 3 providers | 1.5–2 |
| | **Total** | | | | **20–28 ed** |

Not in the engineer estimate: **human calibration labels** (30 decks × 2 raters, about 3 hours each, Q16).

### 4.1 Order and parallel tracks

![Phase 2 milestones](../mocks/flow/p2-milestones.png)

<details><summary>Mermaid source</summary>

```mermaid
flowchart LR
  M0["P2-M0<br/>Verify & decide"] --> M1["P2-M1<br/>Provider layer<br/>(Sarvam only)"]
  M1 --> M2["P2-M2<br/>Groq + Gemini"]
  M1 --> M3["P2-M3<br/>Quality analyser"]
  M2 --> M4["P2-M4<br/>Evaluation pipeline"]
  M3 --> M4
  M1 --> M5["P2-M5<br/>Model selection UX"]
  M4 -. "recommendations" .-> M5
  M3 --> M6["P2-M6<br/>Quality tab"]
  M5 --> M7["P2-M7<br/>Hardening & hand-off"]
  M6 --> M7
  M4 --> M7
```

</details>

- **One engineer:** M0 → M1 → M2 → M3 → M4 → M5 → M6 → M7 (≈ 20–28 ed).
- **Two engineers:** Track A (AI/backend) M0 → M1 → M2 → M4. Track B starts after M1 with M3, so the analyser is
  ready when M4 needs it, then M5 (using a *provisional* catalog with Sarvam recommended until M4's scorecard) and
  M6. Both meet at M7. **Critical path ≈ 13–18 ed** (track B: M0 + M1 + M3 + M5 + M6 + M7; track A is 12–17 ed).

### 4.2 Demo checkpoints

| After | You can see |
|---|---|
| P2-M0 | The facts table filled in, recordings from all 3 providers, and decisions D16–D27 |
| P2-M2 | The same deck generated by Sarvam, Groq and Gemini (model set by an env var, before the picker exists) |
| P2-M4 | **The first scorecard** and the proposed *Recommended* model per task, with the evidence |
| P2-M5 | Picking a model on Home, in the storyboard and in chat; Auto switching provider when one is busy |
| P2-M6 | The Quality tab, and *Fix with AI* improving a flagged slide |

### 4.3 Milestone details

#### P2-M0 · Verify & decide (1.5–2 ed)
- Call each provider's chat endpoint with the **real** `OUTLINE_TOOL`, `SLIDE_TOOL` and `CHAT_TOOLS`:
  forced tool call, `auto` with a two-change request (parallel calls), a plain reply, `max_tokens` cut-off, a bad
  key, and a burst to trigger 429.
- Record each stream into `testing/recordings/{provider}-*.sse` (responses only, never request headers, as in
  Phase 1).
- Fill in 07 §4: reasoning controls, tool schema acceptance (`oneOf`, `const`, `default`), whether streamed tool
  calls carry `index`, usage reporting, rate and token limits, prices, data-use terms.
- Shortlist about 6 models (07 §4 lists the candidates), all GA and pinned.
- **Exit:** decisions D16–D27 recorded in §5; D17 (Gemini endpoint) decided from evidence.

#### P2-M1 · Provider layer, Sarvam only (2–3 ed)
- Move `sarvam-client.ts` to `services/ai/providers/client.ts` with the Sarvam profile; `SarvamError` →
  `AiProviderError`.
- Agents take a `model` (catalog entry). Routes resolve it from the request (default: `AI_DEFAULT_MODEL`, then the
  catalog recommendation).
- Migration `0004_ai_providers` (tested proposal in [`sql/phase-2/`](sql/0004_phase2_proposal.sql)):
  `ai_runs.model_key` with a generated `provider`, `model_selection` (auto/pinned) and `fallback_model_key`, all
  nullable for old rows; the database rejects a fallback on a pinned model (D19). Step dumps get
  `model`, `usage`, `latencyMs`, `ttftMs`.
- The provider **contract test suite** (`services/ai/providers/__tests__/contract.test.ts`), parameterised by
  recording.
- **Exit:** 308 unit + 48 DB tests pass without changes to their assertions.

#### P2-M2 · Groq + Gemini (3–4 ed)
- Groq and Gemini profiles; tolerant parser (07 §4.2); only the schema rewrites M0 proved necessary.
- `lib/env.ts`: optional keys; `GET /api/ai/models` availability (server-side only).
- Error messages name the provider; rate-limit handling per provider.
- **Exit:** contract suite green on all recordings; live smoke per provider (you run it, D24).

#### P2-M3 · Quality analyser (3–4 ed)
- `features/quality/utils/rules.ts` (R01–R16) with one test per rule, reusing `LENGTH_RULES`, `LIMITS`,
  `CHART_RULES`, `LAYOUT_COLUMN_COUNT`. Deck rules run anywhere, including the browser; generation rules need the
  prompt and outline, which the deck no longer holds after generation (08 §2.2).
- `services/ai/agents/quality-judge.ts`: forced `submit_quality_review`; the judge model comes from the catalog,
  and is never from the deck's generating provider.
- `POST /api/decks/:id/quality` (rules + judge, logged as a run of a new kind `quality`); `quality_reports` table.
- **Exit:** mock-mode judge works end to end; partial check on judge failure; reports validated on read.

#### P2-M4 · Evaluation pipeline (4–6 ed)
- `evals/` with cases, fixtures, checks, runner, scorers; `vitest.eval.config.mts`; `npm run eval`,
  `npm run eval:recommend`.
- **The repo's first CI workflow** (there is none today): `npm test`, `test:db`, typecheck, lint, build and the
  replay tier on every PR. Smoke (nightly) and release tiers use eval keys (D24) and a budget (D25).
- Seeded-defect generator (QC-14), calibration import for the human ratings, scorecard markdown, `/internal/evals`.
- **Exit:** first release-tier scorecard; recommendation PR with evidence; analyser calibrated.

#### P2-M5 · Model selection UX (3–4 ed)
- `ModelPicker` (one component, three places): Auto first, then the models **offered** for the task, ranked, each
  labelled with its provider; *Recommended* per task, tags (*Fastest*, *Indian languages*, *Slow*), *Preview*, and
  *Not set up* (disabled, with the reason).
- Persistence: per deck as an optional `aiModel` field on the deck, set by a new `deck.setAiModel` operation (like
  `deck.setBrief`, so it goes through `applyOperation`, saving and undo; optional, so no doc version bump), and
  `user_settings` (default + per task).
- Auto routing and **sticky fallback** (07 §5.3); fallback and model shown in Activity and the chat turn summary.
- **Exit:** keyboard and screen reader checked; a retired model falls back to Auto with a notice.

#### P2-M6 · Quality check in the editor (2–3 ed)
- *Quality* tab next to Activity / AI chat / Slide; score ring, dimension bars, issues grouped by slide; click an
  issue to select its slide.
- *Fix with AI* (a chat turn with the issue's `fixInstruction`), *Check again*, out-of-date state, partial check.
- Automatic check after a generation run (one judge call).
- **Exit:** tests for the tab states; no check ever blocks editing.

#### P2-M7 · Hardening & hand-off (1.5–2 ed)
- Per-user daily quota (Phase 1's Q9 numbers, not built yet), counting runs on all providers and quality checks;
  spend guard on judge calls; axe scan of new screens in light and dark mode.
- README: providers, keys, model choice, quality, evals; `.env.example`; completion report with the scorecard.
- **Exit:** all gates green; live smoke on 3 providers.

### 4.4 If time is short (cut-lines, decided in advance)

| Cut, in this order | Effect |
|---|---|
| 1. Per-task defaults in Settings (keep one default model) | Users can still pick per presentation |
| 2. Automatic quality check after generation (keep *Check again*) | Saves one judge call per run |
| 3. `/internal/evals` page (keep `scorecard.md`) | Same data, read as markdown |
| 4. P2-M6 Quality tab entirely | The analyser still powers the evals |
| **Never cut** | P2-M0 spikes, the contract suite, the replay tier in CI, the cross-provider judge rule, and no silent fallback for pinned models |

---

## 5. Decisions needed

Numbered after Phase 1's D0–D15.

| ID | Decision | Options | Recommendation | Blocks |
|---|---|---|---|---|
| **D16** | How we integrate providers | (a) thin OpenAI-compatible client + profiles · (b) Vercel AI SDK · (c) LLM gateway | **(a)**, with the switch triggers in 07 §3.3 | M1 |
| **D17** | Gemini endpoint | (a) OpenAI-compatible endpoint · (b) native `generateContent` API | **(a) if it passes the M0 contract suite**, otherwise (b) for Gemini only | M2 |
| **D18** | What the user selects | (a) per request only · (b) per presentation + user default · (c) (b) + per-task defaults | **(c)**, with Auto as the default everywhere | M5 |
| **D19** | Fallback when a provider is busy | (a) never · (b) always · (c) Auto falls back (sticky for the run, shown in Activity); a pinned model never does | **(c)**; the proposed schema also rejects a fallback on a pinned run ([02 §10](../phase-1/02-execution-data-model.md#10-phase-2-additions-multi-provider-and-evaluation)) | M2, M5 |
| **D20** | Who decides "Recommended" | (a) a person, by judgement · (b) eval, updated automatically · (c) eval proposes, a person approves the PR | **(c)** | M4, M5 |
| **D21** | Judge model policy | (a) any model · (b) pinned, never from the generating provider | **(b)**; eval results enforce it in the schema, except in judge calibration | M3 |
| **D22** | Who sees the quality analyser | (a) internal only · (b) users, on demand · (c) users, on demand + automatically after generation | **(c)** (cut-line 2 drops the automatic check) | M6 |
| **D23** | Keeping quality reports | (a) AI-data rule: 7 days (D4) · (b) kept with the deck | **(a)**; the latest can be recomputed | M3 |
| **D24** | API keys for development, CI and evals | (a) you run live steps locally, as in Phase 1 (D15) · (b) eval-only keys with spend caps as CI secrets | **(b)**, with (a) until those keys exist | M0, M4 |
| **D25** | Eval cadence and budget | per PR (replay) · nightly (smoke) · on change (release) | **All three**, with a monthly cap you set (Q12) | M4 |
| **D26** | Users bring their own keys | yes · no | **No** in Phase 2 | — |
| **D27** | Provider restrictions and data location | all providers · allow-list per deployment | **Allow-list per deployment** + data location shown in Settings; **paid tiers only in production** | M5 |

---

## 6. Acceptance criteria (Phase 2 is done when…)

1. Outline, generation and chat work end to end on **Sarvam, Groq and Gemini**, verified live on each; the contract
   suite passes on recordings from all three.
2. A provider without a key shows as *Not set up*, and nothing else breaks. Mock mode works for every model.
3. The model picker is on Home, the storyboard and chat. **Auto (recommended) is the default**, *Recommended* comes
   from a release-tier scorecard, and the choice is kept per presentation and per user.
4. With Auto, a busy provider triggers a switch that the user is told about. A pinned model never switches silently.
5. Every AI run records provider, model, tokens and latency, and the Activity tab shows the model.
6. The **replay tier gates CI**; a **release-tier scorecard** exists for ≥ 6 models × 14 cases × 3 repeats.
7. The analyser passes **QC-14** (recall ≥ 90%) and reaches **κ ≥ 0.6** with human raters; the Quality tab shows
   the score, issues and *Fix with AI*.
8. Existing gates still pass (test, test:db, typecheck, lint, build), and the axe scan of new UI is clean.

---

## 7. Risks

| Risk | Likelihood | Mitigation |
|---|---|---|
| Gemini's OpenAI-compatible endpoint behaves differently with our tools | Medium | M0 contract suite decides D17; the native API (via the AI SDK for Gemini only) is the fallback |
| Token-per-minute limits on Groq or Gemini throttle chat (≈ 4K tokens of tool schema per round) | Medium | Measure in M0; backoff and Auto fallback; later, send only the tools a round needs |
| Prompts tuned for Sarvam are weaker on other models | Medium | The eval shows it per model. Add per-model prompt notes only when a case proves they help |
| The judge is unreliable or biased | Medium | Cross-provider rule, calibration (κ), seeded defects; rules carry all blockers |
| Flaky recommendations from run-to-run variation | Medium | 3 repeats, confidence intervals, "tied" results; a person approves every change |
| A model is deprecated or changes silently | Medium | Pinned versions; nightly smoke; retired models fall back to Auto |
| Free-tier data terms (training on prompts) | Medium | Paid tiers in production (D27); eval data is synthetic |
| Eval cost grows | Low | Replay tier is free; release tier only on change; spend caps (D24, D25) |
| Users are confused by many models | Low | Auto by default, *Recommended* badge, short tags; only models that pass a task's blocking cases are offered for it |

---

## 8. Open questions

| # | Question | My assumption if you don't specify |
|---|---|---|
| **Q11** | Time budget and team for Phase 2? | One full-stack engineer + part-time design, ≈ 20–28 ed; Must items first (§4.4) |
| **Q12** | Who provides **Groq and Gemini keys** (paid tier) for spikes, CI evals and production, and what **monthly eval budget**? | As in Phase 1 (D15), you run the live steps locally until eval keys with spend caps exist |
| **Q13** | Which languages matter beyond English? | English + Hindi now (QC-10); others when a native speaker reviews the prompts |
| **Q14** | Should every user see the model picker, or only an "advanced" setting? | Everyone sees it, with Auto as the default (your brief) |
| **Q15** | Show cost or speed hints to users? | Speed and quality tags, no prices (prices change often; cost stays internal) |
| **Q16** | Who rates the 30 calibration decks (2 raters × about 3 h)? | Product + design |
| **Q17** | Is the "PPT quality analyser" meant for **users** (Quality tab) or **internal** only? | Both (D22) |
| **Q18** | Are any providers not allowed for your customers (data residency, contracts)? | All three allowed, paid tiers in production |
