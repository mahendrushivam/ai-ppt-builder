# Design mocks: Phase 2 · multi-provider AI, model choice and quality

Status: **reviewed**; P2-08 and P2-09 were built in the time box (see *As built* under P2-09), P2-01 … P2-07 are the backlog design · Plan: [06](06-phase-2-plan.md) (time box) · Full plan: [old-Plan.md](old-Plan.md) · Stack: [07](07-genai-stack-and-providers.md) · Evaluation: [08](08-evaluation-pipeline.md) · All Phase 2 screens in one file: [Phase2-design-mocks.pdf](../mocks/Phase2-design-mocks.pdf)

- Same tokens, chrome and slide renderer as Phase 1 (`src/screens_phase2.py` imports `parts.py`; new styles are
  scoped to new class names, so Phase 1 renders are unchanged).
- **Every score, time and cost in these mocks is an illustrative placeholder.** No model has been evaluated yet; the
  first real scorecard comes from milestone P2-M4. Each screen carries a dashed *Illustrative numbers* label.
- Model names are examples from the candidate list in [07 §4](07-genai-stack-and-providers.md#4-provider-profiles-what-differs-between-the-three-providers).
  Which model ends up *Recommended* for which task is decided by the eval, not by these mocks.
- Screen ids start with `p2-`. Orange numbered circles are design notes, as in Phase 1.
- **What the time box builds:** [P2-08](#p2-08--time-boxed-build-model-chooser-and-eval-output) (the chooser without Auto or scores, the
  environment configuration, and the eval output) and [P2-09](#p2-09--evaluation-dashboard-for-users-time-box) (the evaluation dashboard for users), plus the *Not configured* and busy-provider states of P2-07 (3, 4)
  in a simpler form. P2-01 … P2-07 are the full design, built from the backlog ([06 §7](06-phase-2-plan.md#7-backlog-from-the-old-plan)).

| Id | Screen | Milestone |
|---|---|---|
| [P2-00a](../mocks/png/p2-00a-architecture.png) | AI architecture (diagram) | P2-M1, P2-M2 |
| [P2-00b](../mocks/png/p2-00b-eval-pipeline.png) | Evaluation pipeline (diagram) | P2-M3, P2-M4 |
| [Milestones](../mocks/flow/p2-milestones.png) | Milestone dependencies (diagram) | all |
| [P2-01](../mocks/png/p2-01-home-model-picker.png) | Home: choose the model | P2-M5 |
| [P2-02](../mocks/png/p2-02-chat-model-choice.png) | Editor: model choice in chat | P2-M5 |
| [P2-03](../mocks/png/p2-03-quality-tab.png) | Editor: quality check | P2-M6 |
| [P2-04](../mocks/png/p2-04-settings-ai-models.png) | Settings: AI models | P2-M5 |
| [P2-05](../mocks/png/p2-05-eval-scorecard.png) | Model evaluation: scorecard (internal) | P2-M4 |
| [P2-06](../mocks/png/p2-06-eval-case-detail.png) | Model evaluation: one case across models (internal) | P2-M4 |
| [P2-07](../mocks/png/p2-07-model-and-quality-states.png) | Model choice & quality: states | P2-M2, P2-M5, P2-M6 |
| [P2-08](../mocks/png/p2-08-timebox-build.png) | **Time-boxed build:** model chooser, configuration and eval output | **06: M1–M5** |
| [P2-09](../mocks/png/p2-09-eval-dashboard.png) | **Time-boxed build:** evaluation dashboard for users | **06: M6** |
| [Timeline](../mocks/flow/p2-timebox-timeline.png) | **Time-boxed build:** milestones by the clock | **06** |

## P2-00 · Architecture and evaluation pipeline

![P2-00a](../mocks/png/p2-00a-architecture.png)

Only the client under the agents changes: a provider-neutral `providers/client.ts`, plain-data profiles for Sarvam,
Groq and Gemini, and a checked-in model catalog. The agents, tools, revision checks, stream protocol and renderer stay
as they are. Details in [07](07-genai-stack-and-providers.md).

![P2-00b](../mocks/png/p2-00b-eval-pipeline.png)

Cases run through the real agents on every candidate model, are scored by case checks and the quality analyser, and
end in a scorecard that proposes the *Recommended* model per task as a pull request. Details in
[08](08-evaluation-pipeline.md).

![Milestones](../mocks/flow/p2-milestones.png)

## P2-01 · Home: choose the model
![P2-01](../mocks/png/p2-01-home-model-picker.png)

1. **The model chip** in the composer. It replaces the static "Sarvam 105B" label of the Phase 1 mock (03); the
   built app shows no model today. It shows the current choice and opens the picker. The choice is saved with the
   presentation.
2. **Auto (Recommended)** is the default. It says which model each step will use, and that it switches provider when
   one is busy (sticky for the run, [07 §5.3](07-genai-stack-and-providers.md#53-fallback-decision-d19)).
3. **Per-task badges** ("Best for slides", "Best for outlines") come from the latest release-tier scorecard. *Fastest*
   comes from measured p95 latency.
4. **Quality score and typical speed**, from the same scorecard, so users can trade quality for speed knowingly.
5. **"Indian languages"** marks the model that did best on QC-10 (Hindi). It's a hint, not a restriction.
6. **"Slow"**: the model passes every required case but fails the speed gate, so it can be chosen by hand but is
   never recommended or used as a fallback.
7. **Evidence**: the date and size of the evaluation, and a link to how models are rated (a user-facing summary of 08).

Models that fail a required case for a task aren't listed for that task at all.

## P2-02 · Editor: model choice in chat
![P2-02](../mocks/png/p2-02-chat-model-choice.png)

1. **The chat composer's model chip**: "Auto · GPT-OSS 120B". Changing it affects this presentation's chat only.
2. **A compact picker** with only the models **offered for chat edits**. In this example Llama 3.3 70B isn't listed
   because it failed the blocking case QC-07 for chat (see P2-06), although it is offered for slides.
3. **The turn summary names the model that actually ran** and how it was chosen: *chosen by Auto*, *your choice*, or
   *switched from … (busy)*. The same line is saved in the Activity tab.
4. **A new Quality tab** joins Activity, AI chat and Slide (P2-03).
5. **Applies from the next message.** Earlier turns keep their own model in the history.

## P2-03 · Editor: quality check
![P2-03](../mocks/png/p2-03-quality-tab.png)

1. **The Quality tab.**
2. **The score (0–100)** with a plain-language summary, and **who checked it**: rules plus an AI review by a model
   from a **different provider** than the one that wrote the slides (decision D21). *Check again* re-runs it.
3. **Seven rubric dimensions (J1–J7)** from the AI review; the weaker ones are amber.
4. **Issues** with a severity filter (major / minor).
5. **An issue card**: the slide, the message, and its source (*Rule R09* or *AI review*), so users can tell an exact
   check from an opinion.
6. **Fix with AI** shows the exact instruction it will send to the chat before sending it. The change then goes
   through the normal chat agent, tools and revision checks. *Go to slide* and *Dismiss* are next to it.
7. **Claims caution (J7)**: numbers or facts that aren't in the prompt are flagged for the user to check, because the
   AI can't verify them.
8. **Thumbnails show issue dots** by severity, so problem slides stand out in the slide list.
9. **When checks run**: deck rules update live as you edit; the AI review (and the rules that need the prompt and
   outline) run after generation or on request ([08 §2.2](08-evaluation-pipeline.md#22-layer-1-rules-deterministic)).
10. **The flagged block is outlined on the canvas** with a short label.

## P2-04 · Settings: AI models
![P2-04](../mocks/png/p2-04-settings-ai-models.png)

1. **AI models** is a new Settings tab (also reachable from the account menu).
2. **Default model: Auto (Recommended)** for new presentations, following future recommendations.
3. **Choose per step**: override Auto for outline, slides or chat edits only.
4. **A pinned choice** is marked *Your choice*, with what that means: if its provider is busy, the app asks before
   using another model.
5. **How models are recommended**, in plain language, with the recommended model, score and typical time per step.
6. **Quality review (judge)**: which model reviews decks, and the cross-provider rule.
7. **Evidence**: date of the last evaluation and a link to the method.
8. **Providers**: status, models, **where data is processed**, and notes such as "Paid tier: prompts aren't used for
   training" (decision D27; the real terms are checked in P2-M0). Keys are never shown.

## P2-05 · Model evaluation: scorecard (internal)
![P2-05](../mocks/png/p2-05-eval-scorecard.png)

Internal page (`/internal/evals`, behind `EVALS_DASHBOARD=1` and an allow-list). The same data is written to
`scorecard.md` for each run.

1. **The run**: number, tier, date and git commit, plus **Compare with** an earlier run.
2. **Run summary**: tier and repeats, cases (public + holdout), models, provider calls (judge calls separately),
   cost against the per-run cap, and duration.
3. **One tab per task** (outline, slides, chat edits, quality judge), listing the cases that belong to it.
4. **Gates**: blocking cases and first-try validity decide whether a model is **offered**; the speed gate decides
   whether it can be **recommended** (08 §3.4).
5. **Quality with its 95% confidence interval**, so close results show up as ties instead of false winners.
6. **Result**: *Recommended*, *Fallback 1–3* (first fallback from another provider), *Offered · not recommended*
   (too slow) or *Not offered* (failed a blocking case).
7. **Passed repeats per case** (of 3) for every model; blocking cases are marked.
8. **The proposed catalog change** with its reasoning and fallback order. *Open pull request* starts the human review
   (decision D20); nothing changes in production before it's merged.
9. **Changes since the previous run** (here after a slides prompt change), and a check that the **holdout set**
   didn't drop more than the public cases (a sign of over-fitting to the cases).

## P2-06 · Model evaluation: one case across models (internal)
![P2-06](../mocks/png/p2-06-eval-case-detail.png)

1. **Repeat selector** (each case runs 3 times) and the raw outputs (tool calls, steps, usage).
2. **The input**: a fixed deck fixture, the message and the selection, identical for every model.
3. **Deterministic checks**, numbered as in the case definition (QC-07 in 08 §4).
4. **The AI judge's part**: which dimension, on which slide, judged by another provider.
5. **The pass rule**, and what failing a blocking case means (the model isn't offered for that task).
6. **Before**: the fixture slide, and a reminder that request settings match production.
7. **A failing model** (1 of 3 repeats passed), outlined in red.
8. **Why it failed**: it also edited slide 4, which wasn't requested, and its reply admits it.
9. **A text diff** of the changed slide for any model, larger than the thumbnails.

## P2-07 · Model choice & quality: states
![P2-07](../mocks/png/p2-07-model-and-quality-states.png)

1. **Storyboard footer**: the model chip sits next to *Generate*, and the time estimate uses that model's speed.
2. **Auto switches provider** after retries, for the rest of the run, and says so in Activity.
3. **A pinned model is busy**: nothing changes; the user can retry or use another model for this one message.
4. **Provider not set up**: its models are disabled with the reason; the rest of the app works.
5. **Model removed from the list**: the presentation moves to Auto, slides aren't touched.
6. **Language hint** (designed now, built later): a Hindi prompt suggests the model that did best on Hindi.
7. **Quality check out of date** after edits, with *Check again*.
8. **Partial check**: if the AI review can't run, the rules-only result is shown and labelled, never an error.
9. **Mock mode**: every model can be picked without keys; answers come from the mock model, as in Phase 1.

## P2-08 · Time-boxed build: model chooser and eval output
![P2-08](../mocks/png/p2-08-timebox-build.png)

What the [under-5-hour plan](06-phase-2-plan.md) delivers, with the defaults agreed in review 3 (Sarvam
`sarvam-105b`, Groq `openai/gpt-oss-120b`, Gemini `gemini-3.8-flash` with same-series fallbacks). Compared with P2-01 … P2-07 there's no
Auto, no scores in the chooser and no Settings page; the choice is remembered in the browser.

1. **Model chooser in the prompt form.** The same `PromptForm` is used on Home and in the editor's generator, so one
   component covers both PPT-building screens. Models are grouped by provider and come from the server's
   configuration; the one in `AI_DEFAULT_MODEL` is marked *Default*. The choice is used for the outline and every
   slide. *How the models compare* opens the evaluation dashboard (P2-09).
2. **Configuration** in the server environment: one key and one model list per provider, a default model, and the
   evaluation settings, including **`EVAL_JUDGE_MODEL`** ([06 §3](06-phase-2-plan.md#3-configuration-the-environment-contract)). Keys never reach the browser.
3. **Chat** uses a compact chooser above the message box, sharing the prompt form's choice.
4. **States:** a listed model whose provider has no key is disabled with the variable to set; when Gemini 3.8 Flash's
   quota is exhausted the run continues on the next model of `GEMINI_FALLBACK_MODELS` with a warning (same provider
   only, review 3); a busy provider without a fallback gives an error that names it and changes nothing.
5. **`npm run eval`** (run live on your machine, because keys aren't shared): judge, models, cases and mode, then
   passes, judge score and p95 time per model. No output is judged by its own provider: Gemini's are judged by GPT-OSS 120B (review 4).
   The run is saved for the dashboard.

## P2-09 · Evaluation dashboard for users (time box)
![P2-09](../mocks/png/p2-09-eval-dashboard.png)

Added in review 2 ([06 M6](06-phase-2-plan.md#m6--evaluation-dashboard-for-users-30-min-planned--review-2-extended-in-review-7)). A page for every signed-in user, so people can see how the models
compare before choosing one.

1. **Model evaluation** in the sidebar, and from *How the models compare* in the chooser.
2. **Run picker**, latest first. Mock runs are labelled *mock*, so they're never mistaken for real results.
3. **The run's settings:** judge model, number of cases, models and repeats, and whether real providers were used.
4. **One card per model:** cases passed out of 10, the judge's mean score across J1–J7, p95 time per call and
   tokens. The model in `AI_DEFAULT_MODEL` is marked *Default*.
5. **Which judge scored the model:** Gemini's outputs are judged by GPT-OSS 120B, the others by Gemini 3.8 Flash, so no model is judged by its own provider (review 4).
6. **Case × model matrix:** a tick with the judge's mean score, *Passed* for rule-only cases, or the failed check in
   red. The note under the table explains the pass rule.
7. **A selected cell** opens its details.
8. **Details:** the case's input, every check with its result, and the judge's score and reason per dimension.
9. **View the slides** the model produced for that case, and the exact prompt and settings.

**As built (M6, review 7)** — screenshots in [P2-M6](milestones/P2-M6-completion.md): the run picker became a
**run list** (status and progress, who started it or `npm run eval`, commit, mode), the model cards show the **change
since the previous run**, and a **Run an evaluation** form (models from the server's configuration, cases grouped as
generation / chat edits / requests the app can't do, repeats) queues a run that runs in the background. The matrix
has 21 cases (EC-01 … EC-21). With more than 3 models, the details panel moves under the matrix.

![Time-box timeline](../mocks/flow/p2-timebox-timeline.png)
