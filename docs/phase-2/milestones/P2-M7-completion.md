# Phase 2 · M7 — Hardening & hand-off, plus your review 8: completion report

Status: **✅ Phase 2 complete, ready for your final review** · Branch: `phase-2` · Plan: [06 §4.1 M7](../06-phase-2-plan.md#m7--hardening--hand-off-20-min--extended-in-review-8)
Time box: 20 min planned · Actual: **≈ 25 min** by the sandbox clock (16:15 → 16:40 UTC, including the documents). The
extra time is review 8's document split. Phase 2 total: **≈ 3 h** of the 5-hour box.

## 1. Your review 8, item by item

| You said | Done |
|---|---|
| The negative-case chat checks help test and evaluate those flows | Kept as they are (EC-15 … EC-21). The **case study** now documents every negative case with a good reply and a false claim side by side ([09 §2.4](../09-evaluation-case-study.md#24-requests-the-app-cant-do-negative-cases)) |
| Bring **AI provider settings into the sidebar** | **AI providers** (key icon) sits under *Model evaluation* in the sidebar, expanded and collapsed, marked as the current page on `/settings/ai` (screenshots 1–2). The account menu link stays. Test added |
| **EC-02 · Sarvam: no slides for 4–5** | Slides 4 and 5 are the two **table** slides. The run didn't say why, so **each failed slide's reason is now recorded** in the check: *"6 of 8 slides written, 2 failed (slide 4: The AI's answer was still invalid after 2 tries: …)"* or a cut-off. Re-run `EVAL_CASES=EC-02` on Sarvam to see the cause; the two likely ones are in [09 §4](../09-evaluation-case-study.md#41-first-runs-team-after-m6). Test added |
| Failures from model quotas; judgement looks good for Phase 2 | Recorded in the case study. Quota failures stay *Not run*, never failed |
| Documentation on the **evals case study data** | New [**09 · Evaluation case study**](../09-evaluation-case-study.md): the data of all 21 cases (fixtures as tables), what good looks like, how to read a failed cell, the first live findings, how the set should grow in production, and how to add a case |
| Document **Phase 1 and Phase 2 separately** for an external reader | `docs/` is now split (below), with a guide per phase and a start page |

## 2. The documents, split by phase

```text
docs/
├── README.md            start here: both phases side by side, reading paths
├── phase-1/             README (guide) · 00 architecture · 01–05 plans · design-mocks.md · milestones/ M0–M7 · sql/
├── phase-2/             README (guide) · 06–09 · old-Plan · design-mocks.md · milestones/ P2-M0–P2-M7 · sql/
└── mocks/               shared images, HTML, diagrams, PDFs and their source (README: how to rebuild)
```

- **Moved with history** (`git mv`, 51 files and folders): `docs/ux-improvement/01–05` → `phase-1/`, `06–08` and
  `old-Plan.md` → `phase-2/`, the milestone reports and screenshots by phase, the SQL by phase,
  `docs/ImplementationPlan.md` → `phase-1/00-implementation-plan.md`, the mocks → `docs/mocks/`.
- **The mocks' notes are split** into `phase-1/design-mocks.md` and `phase-2/design-mocks.md`; `docs/mocks/README.md`
  explains the folder and how to rebuild it.
- **Every link was rewritten** by resolving it against the file's old location: 359 links checked, **0 broken**
  (including anchors). Code comments, `.env.example`, the SQL headers and the mock build scripts point to the new
  paths. Both SQL test scripts still pass from their new folders (21 and 26 checks); the Phase 1 script is now
  executable. The Phase 2 PDF was rebuilt for its new footer.
- **Status lines updated:** 00, 01, 02, 07, 08 and the Phase 2 mocks no longer say *for review* / *planned*.
- **README (app):** a Phase 2 section for every feature and setting (providers and models, the chooser, provider
  settings, evaluating models, the worker), updated architecture, folders, decisions, limits and tests, and a
  *Documentation* section pointing to `docs/README.md`.

## 3. Hardening

| Check | Result | Notes |
|---|---|---|
| **Accessibility scan** (axe-core, WCAG 2.1 A/AA) of `/evals` (page, a cell with its slides, the *Run an evaluation* form), `/settings/ai` and Home with the model chooser open, **light and dark** | ✅ **0 issues** after fixes | **Fixed:** (1) the model chooser's menu hid the page with `aria-hidden` while focusable content stayed inside; it is now a non-modal menu, like the export menu. (2) Dark mode: muted text on the hover/selected background was 4.35:1; the dark `--muted-foreground` is now slightly lighter (4.9:1), which helps every screen. (3) Dark mode: red *Failed* badges were 4.44:1; they use a lighter tint now |
| **Port typo** (P2-M0 note) | ✅ | README and the `docker-compose.yml` comment said 5433; the database runs on **5435** |
| `.env.example` | ✅ | The AI mode comment covers every provider; the outdated *"read from milestone M1"* line is gone |
| Gates | ✅ | `npm test` **78 files / 454** · `npm run test:db` **9 files / 78** · typecheck 0 · lint 0 · build ✅ · `npm run eval` (mock) ✅ |

## 4. Screenshots

| # | Screen |
|---|---|
| 1 | [AI providers in the sidebar](p2-m7/01-sidebar-ai-providers.png), on its settings page |
| 2 | [The collapsed rail](p2-m7/02-sidebar-rail.png) with *Model evaluation* and *AI providers* |

## 5. Phase 2 summary

| Milestone | Commit | What you get |
|---|---|---|
| Plan + reviews 3–4 | `69d1796` · `1c5ebaa` · `f3a8da8` | Time-boxed plan, stack comparison, evaluation design, mocks P2-00 … P2-09 |
| M0 · M1 · M2 | `90d51ad` · `d259606` · `eb305ba` | **Sarvam, Groq and Gemini** behind one client; model selection through the API |
| M3 · M3b | `b9ab6f7` · `6b24643` · `cd54c0a` | **Model chooser** on the PPT screens; **provider settings per user** (encrypted keys); a resize-handle crash fixed |
| M4 · M5 | `c7f1291` · `73dc15c` | **Evaluation pipeline** and **21 cases**, cross-provider judge |
| M6 | `0d03ec4` | **Model evaluation dashboard**, runs from the page in the background, results in the chooser |
| M7 | this commit | Sidebar link, slide-failure reasons, accessibility, README, case study, documents by phase |

## 6. Left for you, and known limits

- **EC-02 on Sarvam:** re-run it to see the recorded reason (cut-off vs invalid table), then decide between shorter
  tables and a higher token budget for Sarvam slides.
- **The unsupported-requests guideline** for the chat prompt (backlog item 9): add it and compare two runs on
  EC-15 … EC-21 now that you have a live baseline.
- Known limits are unchanged from [P2-M6 §Known limits](P2-M6-completion.md#known-limits-honest-list): quotas,
  serverless needs `npm run eval:worker`, 90 seconds before a stopped run shows *interrupted*, dashboard runs spend
  the server's keys (`EVAL_DASHBOARD_RUNS=off` to stop that).
- The backlog (Quality tab in the editor, *Auto* routing, the full scorecard, judge calibration) is in
  [06 §7](../06-phase-2-plan.md#7-backlog-from-the-old-plan).
