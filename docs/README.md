# Documentation: AI Presentation Builder

Start here. The product was built in **three phases**. The documents are kept separately for
each phase, so you can read one without the other. Every phase folder has its own guide with a reading order, what was built, where the
code is and how to check it.

| | Phase 1 | Phase 2 | Phase 3 |
|---|---|---|---|
| **Goal** | Turn the assignment's prototype into a product: accounts, saving, AI streaming, real-time updates | More than one AI provider, a model chooser, and a way to measure which model makes better presentations | **Documents**: a listing, a Word-like editor with images and charts, and PDF export |
| **Built** | Login · decks saved to PostgreSQL · AI steps logged and shown live (Activity) · storyboard outline review with a brief · navigation shell | **Sarvam, Groq and Gemini** · model chooser on the PPT screens · AI provider settings per user · **evaluation pipeline with 21 quality cases** and an AI judge · **Model evaluation** dashboard, with runs started from the page | **Documents list** · **Word-like editor** with styles, page setup and page gaps like Word · **tables, images and charts** · paste from Word · **PDF export** by a background worker (the editor's exact pages) · end-to-end and accessibility tests |
| **Guide** | [**phase-1/README.md**](./phase-1/README.md) | [**phase-2/README.md**](./phase-2/README.md) | [**phase-3/README.md**](./phase-3/README.md) |
| **Plan** | [04 Phase 1 plan](./phase-1/04-phase-1-plan.md) · [05 time-boxed delivery](./phase-1/05-timeboxed-delivery-plan.md) | [06 Phase 2 plan](./phase-2/06-phase-2-plan.md) | [10 Phase 3 plan](./phase-3/10-phase-3-plan.md) · [11 editor & PDF design](./phase-3/11-editor-and-pdf-design.md) |
| **Milestone reports** | [M0 … M7](./phase-1/milestones/) | [P2-M0 … P2-M7](./phase-2/milestones/) | [P3-M0](./phase-3/milestones/P3-M0-completion.md) · [P3-M1–M5](./phase-3/milestones/P3-M1-M5-completion.md) · [P3-M6–M7](./phase-3/milestones/P3-M6-M7-completion.md) |
| **Design mocks** | [Phase 1 mocks](./phase-1/design-mocks.md) ([PDF](./mocks/Phase1-design-mocks.pdf)) | [Phase 2 mocks](./phase-2/design-mocks.md) ([PDF](./mocks/Phase2-design-mocks.pdf)) | [Phase 3 mocks](./phase-3/design-mocks.md) ([PDF](./mocks/Phase3-design-mocks.pdf)) |
| **Code** | The `baseline` commit on `master` (originally branch `phase-1`) | Branch `phase-2`, built on Phase 1 | Branch `phase-3` |

## Reading paths

- **"What does the app do and how do I run it?"** → the app's [README](../README.md) (features, setup, commands,
  architecture), then the phase guides.
- **"Why was it built this way?"** → [00 Implementation plan & architecture](./phase-1/00-implementation-plan.md)
  (the core idea: the AI only produces validated `DeckOperation`s), then [07 Gen AI stack & providers](./phase-2/07-genai-stack-and-providers.md)
  for Phase 2's choice of stack.
- **"How good is each model, and how is that measured?"** → [08 Evaluation pipeline](./phase-2/08-evaluation-pipeline.md)
  (the rubric and the 21 cases) and [09 Evaluation case study](./phase-2/09-evaluation-case-study.md) (the case data,
  how to read results, what the first live runs showed).
- **"What did Phase 3 add?"** → the [Phase 3 guide](./phase-3/README.md): documents with a Word-like editor, images,
  charts and PDF export — the plan, the review decisions, the mocks and the milestone reports.
- **"What's next?"** → `.docx` open and save, planned for the next phase release (review 5), and the rest of the
  [Phase 3 backlog](./phase-3/10-phase-3-plan.md#10-backlog-phase-4-candidates); see the [M6–M7 report's *Next*](./phase-3/milestones/P3-M6-M7-completion.md#next).
- **"What exactly was delivered, and how was it verified?"** → the milestone reports of each phase: every report has
  the checkpoint, the test counts, screenshots and known limits.

## How the documents are numbered

The numbers run across the phases, in the order they were written: **00–05 are Phase 1**, **06–09 are Phase 2**,
**10–11 are Phase 3**.
Two Phase 1 documents have a Phase 2 part, which the Phase 2 guide links to: the competitor analysis
([01, *Phase 2 addendum*](./phase-1/01-competitor-analysis.md)) and the data model ([02 §10](./phase-1/02-execution-data-model.md#10-phase-2-additions-multi-provider-and-evaluation)).

```text
docs/
├── README.md                       ← you are here
├── AI_PresentationBuilder_Assignment.md   the original assignment
├── phase-1/                        Phase 1: plans 00–05, design mocks, milestone reports M0–M7, tested SQL
├── phase-2/                        Phase 2: plans 06–09, design mocks, milestone reports P2-M0–P2-M7, tested SQL
├── phase-3/                        Phase 3: plan 10, design 11, design mocks, milestone reports P3-M0–P3-M7, tested SQL
└── mocks/                          the mock images, HTML, diagrams, PDFs and their source (shared by all phases)
```

## Verify the schema designs yourself

```bash
PGHOST=localhost PGPORT=5435 PGUSER=app docs/phase-1/sql/run-tests.sh
# ✔ schema  ✔ example trace  ✔ queries  ✔ 21 constraint checks

PGHOST=localhost PGPORT=5435 PGUSER=app docs/phase-2/sql/run-tests.sh
# ✔ app migrations 0000–0003  ✔ Phase 2 proposal applies  ✔ example data  ✔ queries  ✔ 26 constraint and cascade checks

PGHOST=localhost PGPORT=5435 PGUSER=app docs/phase-3/sql/run-tests.sh
# ✔ app migrations 0000–0006  ✔ Phase 3 proposal applies  ✔ example data  ✔ queries  ✔ 41 constraint  ✔ 3 cascade checks
```

These are the **design** proposals (tested DDL). The app's real schema is `services/db/schema.ts` and the migrations
in `drizzle/`.

## Caveats

- The competitor analysis was written **without live web access**; items marked ⚠ were to be verified hands-on.
- Phase 2 was planned **without access to the providers' APIs** (only their official SDK packages). The team verified
  the Groq and Gemini flows with real keys in reviews 4–5, and ran the first live evaluations after M6.
- **Scores in the Phase 2 design mocks are placeholders.** Real results are on the app's **Model evaluation** page.
