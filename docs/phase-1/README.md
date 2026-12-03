# Phase 1 guide: accounts, saving, AI streaming and real-time updates

Status: **complete** (milestones M0 … M7, time box 3 h 50 min, delivered in about 4 h) · In this repository: the
`baseline` commit on `master` (built on the original branch `phase-1`) · Next: [Phase 2](../phase-2/README.md)

## 1. What Phase 1 set out to do

The assignment's prototype kept everything in the browser and showed a spinner while the AI worked. Phase 1 turned
it into a product with three pillars, chosen in the reviews of [04](./04-phase-1-plan.md):

1. **Login:** accounts, sessions, every page and API route protected.
2. **AI streaming that is logged:** every AI request is a run with steps, stored for 7 days and shown live.
3. **Real-time updates:** presentations saved to the account after every change, with conflict handling.

Plus the UX findings with the best impact per effort from the audit ([01 §6](./01-competitor-analysis.md#6-top-ux-bets-ranked-by-impact-per-effort)):
a storyboard outline review, a **brief** (audience, tone, text length), outline drafts saved to the account, and a
navigation shell with search and filters.

## 2. Reading order

| # | Document | Read it for |
|---|---|---|
| 00 | [Implementation plan & architecture](./00-implementation-plan.md) | The core idea (the AI only produces validated `DeckOperation`s), the agents and tools, the slide schema. Written before Phase 1; still the architecture today |
| 01 | [Competitor analysis & UX audit](./01-competitor-analysis.md) | Gamma, Beautiful.ai, Copilot and others; 17 UX findings in our app with code evidence; the ranked UX bets. *§7 is Phase 2's addendum* |
| 02 | [Execution data model](./02-execution-data-model.md) | How AI runs and steps are stored: tables, write path, privacy, retention, sizing. *§10 is Phase 2's addition* |
| 03 | [Implementation plan (long-term roadmap)](./03-implementation-plan.md) | The multi-month roadmap (M0–M6, decisions D0–D14) that Phase 1 is the first slice of |
| 04 | [Phase 1 plan](./04-phase-1-plan.md) | Decisions from the review, scope, technical design, task breakdown, acceptance criteria |
| 05 | [Time-boxed delivery plan](./05-timeboxed-delivery-plan.md) | Milestones M0–M7 by the clock, done-criteria, cut-lines, the hand-off smoke test |
| — | [Design mocks](./design-mocks.md) ([PDF](../mocks/Phase1-design-mocks.pdf)) | 11 annotated screens and the user flow |
| — | [Milestone reports](./milestones/) | What each milestone delivered, with tests and screenshots |
| — | [`sql/`](./sql/) | The tested DDL of the execution-log design (`run-tests.sh`) |

## 3. What was delivered, milestone by milestone

| Milestone | Report | Delivered |
|---|---|---|
| M0 | [M0](./milestones/M0-completion.md) | Setup and baseline |
| M1 · M1b | [M1](./milestones/M1-completion.md) · [M1b](./milestones/M1b-completion.md) | PostgreSQL 16 + Drizzle, validated JSON documents, 7-day AI data retention enforced by the database; **mock AI mode** (`AI_MODE=mock`); the database without Docker |
| M2 | [M2](./milestones/M2-completion.md) | **Accounts and sign-in** (scrypt, `HttpOnly` session cookie); every page and API route needs a session |
| M3 | [M3](./milestones/M3-completion.md) | **Real-time saving** to the account with conflict handling (*Load latest / Keep my version*) |
| M4 | [M4](./milestones/M4-completion.md) | **Navigation shell**: collapsible sidebar, Recents, `⌘K` search, Home, All presentations |
| Add-on | [Filters](./milestones/Addon-attribution-filters.md) | *Created by* / *Last edited by* filters (you, the AI, other people) |
| M5 | [M5](./milestones/M5-completion.md) | **Every AI request logged** (runs and steps with the model's structured response); live **Activity** tab |
| M6 · M6b | [M6](./milestones/M6-completion.md) | **Brief** used by every AI request, **storyboard** outline review, **outline drafts saved** to the account |
| M7 | [M7](./milestones/M7-completion.md) | Offline-safe build, accessibility and dark-mode fixes, hand-off smoke test, **the Phase 1 summary** |

Database migrations: `0000_init`, `0001_retention_function`, `0002_deck_attribution`, `0003_planned_deck`.
At hand-off: `npm test` 308 tests, `npm run test:db` 48 tests, all gates green.

## 4. Where the Phase 1 code is

| Area | Code |
|---|---|
| Accounts, sessions, guard | `services/auth/`, `features/auth/`, `proxy.ts`, `app/(auth)/`, `app/api/auth/` |
| Database | `services/db/` (schema, documents validated on read, retention), `drizzle/0000–0003` |
| Saving decks | `features/decks/` (store, sync), `app/api/decks/` |
| AI agents and tools | `services/ai/agents/`, `services/ai/tools/`, the run log `services/ai/steps.ts`, `run-log.ts` |
| Storyboard and brief | `features/ai/components/Storyboard.tsx`, `features/ai/utils/brief-guidance.ts` |
| Navigation shell | `features/shell/` |
| Mock AI | `services/ai/mock/` |

The app's [README](../../README.md) describes every feature, setting and command, marked *(Phase 1)* where it helps.

## 5. Decisions that still hold in Phase 2

- The AI only produces **`DeckOperation`s**, validated by the same schema as manual edits, with revision checks.
- **JSON documents in PostgreSQL, validated with zod on every read**; TEXT + CHECK instead of enums.
- **AI data is kept at most 7 days**, enforced by the database. (Evaluation runs from Phase 2 are synthetic data and
  are kept.)
- **No real network in tests**: MSW mocks every external API, and an unmocked request fails the run.
