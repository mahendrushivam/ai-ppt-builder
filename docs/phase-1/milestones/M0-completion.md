# M0 — Setup & baseline: completion report

Status: **✅ complete, ready for review** · Branch: `phase-1` · Plan: [05 §3](../05-timeboxed-delivery-plan.md)
Time box: 15 min · Actual: **≈ 5 min** (08:35:52 → 08:40:25 UTC). The saved 10 min go into the buffer.

## Done criteria

| Criterion (from plan) | Result | Evidence |
|---|---|---|
| `npm ci` | ✅ | 865 packages in 36 s, exit 0 |
| Existing test suite green (before any change) | ✅ | **42 files / 224 tests passed** |
| Typecheck and lint green (before any change) | ✅ | `npm run typecheck` exit 0 · `npm run lint` exit 0 |
| `drizzle-orm`, `drizzle-kit`, `pg` installed | ✅ | `drizzle-orm 0.45.4`, `pg 8.23.1` (deps) · `drizzle-kit 0.31.11`, `@types/pg 8.23.1` (devDeps) |
| `docker-compose.yml` | ✅ | `postgres:16-alpine`, named volume `db-data`, `pg_isready` healthcheck, port overridable with `DB_PORT` |
| `.env.example` | ✅ | `DATABASE_URL`, `AI_MODE` (used from M1b), `SARVAM_API_KEY` (only for `live`) |
| Still green after the dependency changes | ✅ | 224/224 tests · typecheck 0 · lint 0 (including the new script) |

## What changed

| File | Change |
|---|---|
| `docker-compose.yml` | **New.** Local PostgreSQL 16 (`app` / `app` / `ai_ppt_builder`) |
| `.env.example` | **New.** The committed template; `.env.local` stays git-ignored |
| `.gitignore` | `!.env.example` added. `.env*` would otherwise have ignored the template (checked with `git check-ignore`) |
| `scripts/db-check.mjs` | **New.** `npm run db:check` loads `.env.local` the same way Next.js does (`@next/env`), connects, and requires PostgreSQL ≥ 16. It gives clear messages when the database isn't running or the URL is missing |
| `package.json` | 4 dependencies; scripts `db:up` (`docker compose up -d --wait`), `db:down`, `db:logs`, `db:psql`, `db:check` |
| `README.md` | Setup now uses `cp .env.example .env.local`; new "Local database" section; Docker added to the requirements |

No application code (`app/`, `features/`, `services/`, `lib/`) was changed in M0.

## Verification done here

| Check | Result |
|---|---|
| `db:check` against PostgreSQL **16.15** set up exactly like the compose file | `✔ Connected to "ai_ppt_builder": PostgreSQL 16.15` |
| `db:check` with a wrong port | exit 1, "Could not connect … Start it with: npm run db:up" |
| `db:check` without `DATABASE_URL` | exit 1, "Copy .env.example to .env.local first." |
| Compose file parses; credentials match `.env.example` | ✅ (YAML parsed, URL compared) |
| Dev server boots | `next dev` → HTTP 200, `<title>AI Presentation Builder</title>` |

## Limitations of this sandbox (not defects)

1. **No Docker here.** `db:up` / `db:psql` / `db:logs` can't run in the sandbox. I used a native PostgreSQL 16 with identical settings instead. **Please run the 2-minute check below on your machine.**
2. **Google Fonts is blocked here**, so `next dev` falls back to a system font (a warning only), and **`next build` can't be verified in this sandbox.** It needs internet to download Geist, as it did before Phase 1. On your machine it works as before.

## Your 2-minute check

```bash
git checkout phase-1
npm ci
cp .env.example .env.local        # add SARVAM_API_KEY if you want live AI later
npm run db:up                     # expect: container ai-ppt-builder-db ... Healthy
npm run db:check                  # expect: ✔ Connected to "ai_ppt_builder": PostgreSQL 16.x
npm test                          # expect: 42 files, 224 tests passed
```

## Next: M1 (database foundation, 25 min)

Drizzle config and schema (`users`, `sessions`, `decks`, `ai_runs`, `ai_steps`), the first migration, `db:migrate` / `db:reset`, zod validation of every JSON read, 7-day retention (run opportunistically plus `db:retention`), and DB tests against PostgreSQL 16.
