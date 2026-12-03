# Phase 2 guide: multiple AI providers, model choice and model evaluation

Status: **complete** (milestones P2-M0 … P2-M7 and M7b, time box under 5 hours) · Branch: `phase-2` (built on Phase 1) ·
Before this: [Phase 1](../phase-1/README.md)

## 1. The brief and how it was met

| You asked for | Delivered |
|---|---|
| A multi-provider AI service supporting at least **Sarvam, Groq and Gemini** | One provider-neutral client with a profile per provider; defaults `sarvam-105b`, `openai/gpt-oss-120b`, `gemini-3.8-flash` (same-provider fallbacks when a quota is used up). Configured in the environment, and **per user** in *AI providers* |
| An **AI evaluation pipeline** for the PPT quality analyser, with **at least 10 numbered quality cases** | `npm run eval` and the **Model evaluation** page: **21 cases (EC-01 … EC-21)** through the real agents, rule checks plus an AI judge from another provider (J1–J7), results saved and compared run to run |
| The user can **select the recommended model** | A **model chooser** on Home, in the editor's generator and in chat, showing each model's latest evaluation result and linking to the comparison; the server's default (`AI_DEFAULT_MODEL`) and each user's default are marked |
| A **milestone-based approach** | Plan [06](./06-phase-2-plan.md): milestones M0 … M7 with checkpoints and cut-lines, one completion report per milestone |
| **Design mocks** | [Phase 2 design mocks](./design-mocks.md) P2-00 … P2-09 ([PDF](../mocks/Phase2-design-mocks.pdf)), plus screenshots of what was built in each report |
| The **tech stack for the Gen AI agentic flow** | [07](./07-genai-stack-and-providers.md): options compared (thin client vs Vercel AI SDK vs LangChain/LangGraph vs hosted agents); chosen: a thin TypeScript client and plain-data profiles, no new dependency, with the conditions for switching later |

## 2. Reading order

| # | Document | Read it for |
|---|---|---|
| 06 | [**Phase 2 plan**](./06-phase-2-plan.md) | The time-boxed plan and its current state: scope, the environment contract (§3), milestones (§4), the cases (§5), cut-lines, backlog (§7), hand-off check (§8), decisions (§9) |
| 07 | [Gen AI stack & multi-provider architecture](./07-genai-stack-and-providers.md) | Which stack for the agentic flow and why; what differs between Sarvam, Groq and Gemini; model catalog and fallback design |
| 08 | [PPT quality analyser & evaluation pipeline](./08-evaluation-pipeline.md) | The analyser design (rules R01–R16, judge rubric J1–J7), the quality cases QC-01 … QC-14 and **the 21 built cases (§4.1)** |
| 09 | [**Evaluation case study**](./09-evaluation-case-study.md) | The data of every case, how to read a result, what the first live runs showed, how the cases should grow in production |
| — | [Design mocks](./design-mocks.md) | Annotated screens P2-00 … P2-09, with how the built screens differ |
| — | [Milestone reports](./milestones/) | What each milestone delivered, with tests and screenshots (§4 below) |
| — | [old-Plan.md](./old-Plan.md) | The first, fuller proposal (20–28 engineer-days): now the backlog |
| — | [`sql/`](./sql/) | The tested DDL of the full Phase 2 schema proposal (the time box built a smaller version) |
| 01 §7 | [Competitor addendum](../phase-1/01-competitor-analysis.md#7-phase-2-addendum-model-choice-and-quality-checks) | How other products handle model choice and quality checks (in the Phase 1 document) |
| 02 §10 | [Data model additions](../phase-1/02-execution-data-model.md#10-phase-2-additions-multi-provider-and-evaluation) | The Phase 2 tables, as built (in the Phase 1 document) |

## 3. Reviews and what each changed

| Review | Decision |
|---|---|
| Plan (2026-11-17) | The full proposal ([old-Plan](./old-Plan.md), 20–28 engineer-days) was replaced by a **time box of under 5 hours** ([06](./06-phase-2-plan.md)); the rest became the backlog |
| 2 | An **evaluation dashboard for users** (M6) |
| 3 | Groq `openai/gpt-oss-120b`, Gemini `gemini-3.8-flash` with **same-provider fallback** on an exhausted quota; mocked providers with dummy keys in tests |
| 4 | A **cross-provider judge**: Gemini judges, Groq's gpt-oss-120b judges Gemini's outputs; keys verified by the team |
| 5 | Live checks by the team: Groq sends each answer in one chunk, Gemini streams; both shapes in the tests |
| 6 | **Provider settings per user** (M3b): own keys (encrypted) and models in the app |
| 7 | **21 cases** including seven requests the app can't do; **start evaluations from the dashboard** in the background, with limits; change since the previous run; results in the chooser |
| 8 | **AI providers in the sidebar**; why a slide failed is recorded; the **case study** (09); the documents **split by phase** (M7) |
| 9 | After live runs of EC-15 … EC-21 on Sarvam and EC-02 again: the negative-case check accepts a **named substitute** and quotes the reply when it fails; slides are matched to their outline item; the chat prompt gets a **rule for requests the tools can't do** (M7b) |

## 4. What was delivered, milestone by milestone

| Milestone | Report | Delivered |
|---|---|---|
| M0 | [P2-M0](./milestones/P2-M0-completion.md) | Set up and baseline |
| M1 | [P2-M1](./milestones/P2-M1-completion.md) | **Provider layer**: one client, profiles for Sarvam, Groq and Gemini, tolerant stream parser, configuration from the environment |
| M2 | [P2-M2](./milestones/P2-M2-completion.md) | **Model selection through the API**: `model` in the outline, generate and chat requests, checked on the server |
| M3 | [P2-M3](./milestones/P2-M3-completion.md) | **Model chooser** on Home, the generator and chat |
| M3b | [P2-M3b](./milestones/P2-M3b-completion.md) | **Provider settings per user**: keys (AES-256-GCM), models, default model, *Test connection* |
| M4 | [P2-M4](./milestones/P2-M4-completion.md) | **Evaluation pipeline core**: runner through the real agents, cross-provider judge, `eval_runs` table, `npm run eval` |
| M5 | [P2-M5](./milestones/P2-M5-completion.md) | **The 21 cases** with fixtures and check helpers |
| M6 | [P2-M6](./milestones/P2-M6-completion.md) | **Model evaluation dashboard**, runs started from the page (background queue, at most 3 at once, one per user), changes since the previous run, results in the chooser |
| M7 | [P2-M7](./milestones/P2-M7-completion.md) | Hardening and hand-off: sidebar link to *AI providers*, slide-failure reasons, accessibility scan, README, the case study, documents split by phase |
| M7b | [P2-M7b](./milestones/P2-M7b-completion.md) | Review 9: EC-19 and EC-02 evaluated; check fixes (named substitutes, reasons with the reply, slides matched by outline item); the chat's rule for unsupported requests |

Database migrations added: `0004_user_ai_settings`, `0005_eval_runs`, `0006_eval_run_jobs` (run `npm run db:migrate`).

## 5. Where the Phase 2 code is

| Area | Code |
|---|---|
| Provider client, profiles, configuration | `services/ai/providers/` (`client.ts`, `profiles.ts`, `config.ts`, `models.ts`) and the stream parser `features/ai/utils/chat-stream.ts` |
| Users' keys and models | `services/ai/providers/{secrets,settings,user-config}.ts`, `services/db/ai-settings.ts`, `features/settings/`, `app/(app)/settings/ai/`, `app/api/settings/ai/` |
| Model chooser | `features/ai/components/ModelPicker.tsx`, `features/ai/hooks/use-model-choice.ts`, `use-ai-models.ts`, `app/api/ai/models/` |
| Evaluation: cases, checks, judge, runner | `evals/` (`cases/`, `fixtures/`, `checks.ts`, `judge.ts`, `runner.ts`, `run.eval.ts`), `vitest.eval.config.mts` |
| Evaluation: runs and queue | `services/db/eval-runs.ts`, `services/evals/` (`runs.ts`, `worker.ts`, `options.ts`), `app/api/evals/` |
| Evaluation dashboard | `app/(app)/evals/`, `features/evals/` (`schema.ts`, `compare.ts`, `components/`) |
| Test helpers | `testing/msw/providers.ts` (each provider's wire format), `testing/evals.ts` |

## 6. Run it

```bash
npm run db:up && npm run db:migrate
AI_MODE=mock npm run dev            # everything without keys: every model answered by the mock AI
# with keys in .env.local (SARVAM_API_KEY, GROQ_API_KEY, GEMINI_API_KEY; AI_KEYS_SECRET for users' own keys):
npm run dev                         # choose a model on Home; Model evaluation → Run an evaluation
npm run eval                        # the same evaluation from a terminal
```

Every setting is in `.env.example` and in the app's [README](../../README.md#ai-providers-and-models-phase-2). The
hand-off check is [06 §8](./06-phase-2-plan.md#8-hand-off-check-on-your-machine-15-min).

## 7. Known limits and what's next

- Evaluation results depend on the providers' **quotas** (cases are then *Not run*, never failed) and, for Sarvam, on
  its 4,096-token output cap for long slides ([09 §4](./09-evaluation-case-study.md#41-first-runs-team-after-m6)).
- Evaluations from the dashboard need a **long-running process**; on serverless hosting run `npm run eval:worker`.
- The analyser in the editor (Quality tab), *Auto* routing across providers and the full scorecard are designed
  (08, 07, mocks P2-01 … P2-07) and are the **backlog**: [06 §7](./06-phase-2-plan.md#7-backlog-from-the-old-plan).
