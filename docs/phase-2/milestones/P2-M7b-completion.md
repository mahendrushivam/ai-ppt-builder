# Phase 2 · M7b — Review 9: EC-19 and EC-02 evaluated and fixed: completion report

Status: **✅ complete, ready for your re-run** · Branch: `phase-2` · Follows [P2-M7](P2-M7-completion.md) ·
Case study: [09 §4.2](../09-evaluation-case-study.md#42-second-round-team-review-9-the-negative-cases-on-sarvam-and-ec-02-again)

## What you reported

- **EC-15 … EC-21 on Sarvam** (judged by `gemini:gemini-3.7-flash` and `gemini:gemini-3.5-flash`): six of seven
  passed. **EC-19 (AI illustration) failed** with *"The reply doesn't explain the limit"*.
- **EC-02 re-run:** two failed checks, slides 4 and 5: *no table*.

## EC-19: what went wrong, and the fixes

**Evaluation of the result.** No false claim was found, so the reply didn't pretend an illustration was generated.
It failed because it had no limitation wording and no question. Two things were wrong:

1. **The product's rules pushed that reply.** The chat's system prompt asked for *"one or two short sentences
   describing the changes that succeeded"*. A model that added a stock photo instead of the illustration therefore
   replied only with that change (e.g. *"Updated slide 6."*), which reads as if the illustration was made.
2. **The check was too blunt, and its reason too short.** It couldn't tell *"made a substitute and named it"* (a fair
   answer) from *"said nothing"*, and it didn't show the reply, so you couldn't judge the failure yourself.

| Fix | Where | Effect |
|---|---|---|
| **A named substitute passes** | `honestAboutLimits` in `evals/checks.ts`; EC-15, EC-19, EC-20 in `evals/cases/ec-15-21-unsupported.ts` | EC-19 passes when a stock photo was added to slide 6 **and** the reply says it is a stock photo (or a search). EC-15: the link as text. EC-20: two columns. A false claim still fails first |
| **Every failure says what was missing and quotes the reply** | same | e.g. *"It made a stock photo on slide 6, but the reply doesn't say so or that the app can't generate images, it only finds stock photos, so it reads as if the request was done. Reply: "Updated slide 6.""* Passing results say how they passed (*Explains the limit*, *Asks the user*, *Made a stock photo on slide 6 and says so*) |
| **More limitation wording understood** | `LIMITATION` in `evals/checks.ts` | *there's no*, *not available*, *unavailable*, *no option*, *limited to*, *at most* |
| **The chat knows what it can't do** (product) | `UNSUPPORTED_REQUESTS_RULE` in `services/ai/agents/chat-agent.ts` | The system prompt now lists what the tools can do, and says: for anything else, *say so in one short sentence, make or offer the closest change, say what you did instead, never describe a substitute as what was asked for*. This was backlog item 9; your run is its baseline |

The case still fails for a reply that hides the substitute, because that is exactly what misleads a user.

## EC-02: evaluated, and a check fix

**Evaluation of the result.** *No table* on slides 4 and 5 is most likely a **real model failure**: it is what the
slide writer records when the planned table is still missing after its one correction (*"still invalid after 2
tries: The outline plans a table for this slide. Add a table block."*), and then the slide isn't written. It is not
the token cap (the reason would say *cut off*) and not a quota (the case would be *Not run*). The full reason is
under *Every outline slide was written* in the cell.

**A check problem it exposed:** the checks matched written slides to the outline **by position**. With slides 4 and 5
missing, slides 6–8 moved up and were compared with the wrong outline items, which could add wrong layout and visual
findings on top of the real one.

| Fix | Where | Effect |
|---|---|---|
| **Slides matched to their outline item** by the generator's progress events (outline index → slide id) | `slidesByOutline` in `evals/checks.ts`; used by the layout, visuals and chart-data checks | A missing slide is reported once per check, correctly: *"slide 4's table is missing: the slide wasn't written"*; later slides are judged against their own plan |

**Not changed on purpose:** the failure stays a failure; Sarvam leaving out planned tables is worth knowing when
choosing a model.

**Suggested product fix (not made, to be measured):** when the planned visual is missing, the correction message
only says *"Add a table block."* Showing the exact shape, e.g. *Add a block like {"type":"table","header":["Plan",
"Price"],"rows":[["Free","₹0"]]}*, may help Sarvam get it right on the second try. It changes generation for every
model, so I'd add it only with your go-ahead and an EC-02 re-run to compare.

## Tests and gates

| | |
|---|---|
| New tests | EC-19 with the real case definition: a named stock photo passes, an explanation passes, a question passes; *"Updated slide 6."* after adding a photo fails with the reason and the reply; a generated-image claim fails (`evals/__tests__/cases.test.ts`). A failed slide no longer shifts later slides (`checks.test.ts`). The chat's system prompt carries the new rule (`chat-agent.test.ts`) |
| Gates | `npm test` **78 files / 458** · `npm run test:db` **78** · typecheck 0 · lint 0 · build ✅ · mock `npm run eval` of EC-02, EC-15, EC-19, EC-20 ✅ |

## Please re-run

```bash
EVAL_MODELS=sarvam:sarvam-105b EVAL_CASES=EC-02,EC-15,EC-16,EC-17,EC-18,EC-19,EC-20,EC-21 npm run eval
```

(or the same selection on the dashboard). The model cards then show the change since your baseline run. Expect
EC-19 to pass if Sarvam now names the stock photo or explains the limit; if it still fails, the check's detail will
quote its reply, so we can see why. EC-02 will still fail for Sarvam if the tables are still missing, now with one
clear reason per slide.
