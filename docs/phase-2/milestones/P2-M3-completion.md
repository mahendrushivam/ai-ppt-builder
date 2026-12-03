# Phase 2 · M3 — Model chooser on the PPT screens: completion report

Status: **✅ complete, ready for review** · Branch: `phase-2` · Plan: [06 §4.1 M3](../06-phase-2-plan.md#m3--model-chooser-on-the-ppt-screens-40-min)
Time box: 40 min · Actual: **≈ 20 min** (11:44:50 → 12:05 UTC; the sandbox clock was reset between M2 and M3, so this
is measured from the new start). Including the browser check, the work stays well ahead of plan (≈ 95 min).

Review 5 input applied: the team verified the Groq and Gemini flows with real keys. **Groq sends each answer as one
complete chunk; Gemini streams incrementally.** The Groq mock now answers exactly like that, a parser test covers it,
and 07 §4 records both as verified.

## Checkpoint C

| Criterion (from plan) | Result | Evidence |
|---|---|---|
| Choosing Gemini sends the Gemini model with the outline and **every** slide request | ✅ | RTL flow test in the editor (the same `PromptForm` as Home): outline and generate requests carry `gemini:gemini-3.8-flash`. **In the real app** (mock AI, Playwright): `/api/ai/outline`, `/api/ai/generate` and `/api/ai/chat` all sent `gemini:gemini-3.8-flash`, and the server accepted it |
| RTL tests | ✅ | `ModelPicker.test.tsx` (6): grouped list with *Default*, keyboard use, remembering the choice, choosing the default again stores no choice, *Not configured* disabled with the variable, a forgotten model falls back, a failed list uses the default. `ModelChoice.test.tsx` (3): prompt form → outline + slides, shared with chat, no choice → no `model` sent |
| Keyboard-operable | ✅ | Enter opens the menu, arrow keys move, Enter chooses (Radix menu with `menuitemradio` roles); the trigger has a full accessible name, e.g. "AI model: Gemini 3.8 Flash (Gemini). Change model" |
| *Plus:* the quota-switch warning in the generation view | ✅ | A `warning` event shows as a warning notice while slides are written (M2 note) |
| Gates | ✅ | `npm test` **65 files / 363 tests** (353 + 10 new) · `npm run test:db` **49 / 49** · typecheck 0 · lint 0 · no `act()` warnings |

Screenshots from the real app (mock AI): [home chooser](p2-m3/1-home-model-chooser.png) ·
[editor and chat with Gemini chosen](p2-m3/2-editor-chat-with-gemini-chosen.png) · [chat chooser open](p2-m3/3-chat-compact-chooser.png)

![Home chooser](p2-m3/1-home-model-chooser.png)

## What changed

| File | Change |
|---|---|
| `features/ai/components/ModelPicker.tsx` | **New.** Models grouped by provider with their model id, *Default* badge, *Not configured: set GEMINI_API_KEY on the server* (disabled), mock-mode note. `compact` variant for chat |
| `features/ai/hooks/use-model-choice.ts` | **New.** One choice per browser in `localStorage` (validated on read; `null` = server default). Choosing the default stores no choice, so a later change of `AI_DEFAULT_MODEL` applies |
| `features/ai/hooks/use-ai-models.ts` | **New.** Loads `GET /api/ai/models` once per page, validated with zod |
| `services/ai/api/api.ts` | Every outline, generate and chat request gets the current choice in **one place** (`withModelChoice`); a request that names a model keeps it |
| `PromptForm.tsx` | Chooser next to *Draft outline*. The form is used on Home and in the editor's generator, so both get it |
| `ChatPanel.tsx` | Compact chooser on its own row above the message box (first tried next to the hint, which squeezed the hint in the narrow panel) |
| `use-generation.ts`, `GenerationProgress.tsx` | The last `warning` of a run is shown as a notice |
| `testing/msw/server.ts`, `testing/stores.ts`, `testing/setup.ts` | A default handler for `GET /api/ai/models` (the chooser loads it on every render, so all existing prompt-form and chat tests keep passing), and the choice is reset between tests |
| `testing/msw/providers.ts`, parser test, 07 §4 | Groq answers in one complete chunk; Gemini incrementally (verified by the team) |

**Unchanged for users who don't choose:** without a choice, requests name no model and the server's default applies;
the existing flow test still checks the outline request body exactly.

## Notes

- **Groq replies appear at once.** Because Groq sends the whole answer in one chunk, a chat reply on Groq appears in
  one go instead of word by word; the *Thinking* / *Updating slides* status still shows while it works. Nothing to
  change unless you want a typing effect.
- The link from the chooser to the evaluation dashboard comes in M6 with the dashboard itself, so there's never a
  link to a page that doesn't exist yet.

## Decision I'd like from you (doesn't block M4)

**Show each model's latest evaluation result in the chooser?** You asked for better analysis of models at the UI
level. Once the dashboard exists (M6), each chooser row could show a one-line summary from the latest live run, e.g.
"8/10 cases · judge 4.3", with *How the models compare* linking to the dashboard. About 10 minutes in M6, and we're
ahead. **My assumption if you don't say otherwise: yes**, only for live runs (never mock), and the row shows
"Not evaluated yet" until a run exists.

## Next: M4 · Evaluation pipeline core (50 min)

`evals/` (case type, runner, check helpers, judge agent), `vitest.eval.config.mts`, `npm run eval`; the judges from
`EVAL_JUDGE_MODEL` and `EVAL_ALT_JUDGE_MODEL` (never the output's own provider); migration `0004_eval_runs` to save
each run in the app database; the mock model answers the judge tool. Checkpoint D: one case runs end to end in mock
mode and is saved.
