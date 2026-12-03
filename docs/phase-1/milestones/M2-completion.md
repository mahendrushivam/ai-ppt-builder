# M2 — Login: completion report

Status: **✅ complete, ready for review** · Branch: `phase-1` · Plan: [05 §3](../05-timeboxed-delivery-plan.md) · Mocks: 01, 02
Time box: 35 min · Actual: **≈ 13 min** (11:48:38 → ~12:02 UTC). Cumulative buffer: **≈ 48 min ahead**.

Defaults used (confirmed by "proceed"): open sign-up (name, email, password ≥ 10 characters), no password reset, browser-session cookie unless "Keep me signed in for 7 days" is ticked. Sign-in lockout stays in the backlog, as planned.

## Done criteria

| Criterion (from plan) | Result | Evidence |
|---|---|---|
| scrypt password hashing | ✅ | `services/auth/password.ts`: N=2^15, r=8, p=3 (OWASP), salted, parameters stored per hash, constant-time compare, tampered hashes never match |
| `session` cookie, hashed token in DB, 7-day option | ✅ | `HttpOnly; SameSite=Lax; Path=/` (+ `Secure` in production). Only the SHA-256 of the token is stored. 7 days when remembered, otherwise a browser-session cookie and a 24-hour server session |
| Sign-up / sign-in / sign-out | ✅ | `app/api/auth/{sign-up,sign-in,sign-out}` → `services/auth/routes.ts` |
| `requireUser()` on every `/api/*` | ✅ | Chat, outline, generate and image search. **401** without a session, **403** for cross-site browser requests, **503** if sessions can't be checked. A test runs the real guard against all four routes |
| Redirect to `/sign-in` | ✅ | `proxy.ts` (Next 16's renamed middleware) for visitors without a cookie, **keeping the deep link** (`?next=`); the signed-in layout validates the session **in the database** |
| Sign-in screen (mock 01) | ✅ | [`m2/1-sign-in.png`](m2/1-sign-in.png) |
| States (mock 02) | ✅ | Create account with live rules [`m2/2-create-account-rules.png`](m2/2-create-account-rules.png), submitting [`m2/4-submitting.png`](m2/4-submitting.png), wrong password [`m2/5-wrong-password.png`](m2/5-wrong-password.png), account menu + sign out [`m2/3-dashboard-account-menu.png`](m2/3-dashboard-account-menu.png) |
| **Checkpoint A: the app is private per user** | ✅ | Browser run below |
| Nothing broken | ✅ | `npm test` **49 files / 264 tests** (was 240) · `test:db` **31** (was 22) · typecheck 0 · lint 0 |

## Security behaviour (each one tested)

| Behaviour | Test |
|---|---|
| A wrong password and an unknown email get the **same response**, and the unknown email still runs a full scrypt check on a decoy hash, so timing doesn't reveal accounts | `auth.db.test.ts` |
| The database stores the token's hash, never the token | `auth.db.test.ts` |
| Expired sessions don't work | `auth.db.test.ts` (**caught a deliberate bug**: expiry check removed) |
| Sign-out deletes the session server-side; the old cookie stops working | `auth.db.test.ts` |
| Duplicate email, in any letter case, gets 409 with the message next to the email field | `auth.db.test.ts` |
| `?next=` can't redirect to another site (`https://…`, `//…`, `/\…`) | `credentials.test.ts` |
| Tampered password hashes (huge or invalid cost) are refused without running scrypt | `password.test.ts` |
| Protected routes never call the AI without a session | `auth-required.test.ts` |

## Verified in the running app (sandbox, mock AI, local PostgreSQL)

| Step | Result |
|---|---|
| `GET /` signed out | 307 → `/sign-in` |
| `GET /decks/deck_…` signed out | 307 → `/sign-in?next=%2Fdecks%2Fdeck_…` |
| Forged cookie | Layout check → `/sign-in`; the sign-in page renders (no redirect loop) |
| API without a session | `401 {"error":{"code":"unauthenticated","message":"Your session has ended. Sign in again to continue."}}` |
| Create account (email typed in mixed case) | Lands on `/`; cookie `session`, HttpOnly, SameSite=Lax; DB email stored in lower case, password `scrypt$32768$8$3$…` |
| AI while signed in | Outline drafted ✔ |
| Sign out | → `/sign-in`, cookie gone, session row deleted |
| Deep link signed out, then wrong password, then right password | Error shown; then **back at the exact deck** |

## Design decisions made in M2 (please check)

| Topic | Decision |
|---|---|
| **Where protection lives** | Three layers: `proxy.ts` (fast, cookie present?), `app/(app)/layout.tsx` (session valid in DB?), `requireUser()` in each API route (session valid in DB?). The proxy alone is never trusted |
| **Route groups** | `app/(app)/…` (signed-in: `/`, `/decks/…`, `/decks/…/print`) and `app/(auth)/sign-in`. URLs didn't change; files were moved with `git mv` |
| **Route handlers don't use `next/headers`** | They read and set the cookie on `Request`/`Response`, so they're tested with a real database (`auth.db.test.ts`) |
| **CSRF** | `SameSite=Lax` plus an `Origin` check on every POST |
| **Messages** | All auth errors use the same `{ error: { code, message, retryable, field? } }` shape the AI client already reads. The AI client turns a 401 into "Your session has ended. Sign in again to continue." |
| **Account menu** | Avatar menu (name, email, Sign out) in the existing dashboard and editor headers; it moves into the sidebar profile in M4 |
| **Dropdown** | `DropdownMenuLabel` and `DropdownMenuSeparator` added to the design system (shadcn style) |

## Found and fixed during M2

| Found | Fix |
|---|---|
| Lint warned about `window.location.assign()` for sign-out | Uses the router (`replace` + `refresh`) |
| That change made **19 editor tests fail**: they render the editor outside the Next router, and the account menu now called `useRouter()` | Split the menu: only the signed-in inner component uses the router; all 264 tests pass. Caught by re-running the full suite before reporting |
| The browser script's "alert" check hit Next's hidden route announcer | Checked for our alert specifically (2 alerts on the page; ours has the right text) |

## Known limitations (by plan, fixed in later milestones)

- **Presentations are still saved in the browser** (`localStorage`) until **M3**. Until then, two accounts on the same browser see the same decks. M3 moves decks to the server per user.
- **"Session expired" while editing** currently shows the message in the chat or generation panel; the full modal (mock 02-5) is backlog polish.
- **Sign-in lockout** (mock 02-3) and **password reset** are backlog (planned).

## What changed

| Area | Files |
|---|---|
| Auth core | `services/auth/{password,sessions,users,guard,current-user,routes}.ts` |
| API | `app/api/auth/{sign-up,sign-in,sign-out}/route.ts`; `requireUser` added to `app/api/ai/{chat,outline,generate}` and `app/api/images/search` |
| Pages | `proxy.ts`; `app/(app)/layout.tsx`; `app/(auth)/sign-in/page.tsx`; existing pages moved into `app/(app)/` |
| UI | `features/auth/components/{SignInScreen,AccountMenu,CurrentUserProvider}.tsx`; account menu in `DeckDashboard` and `DeckEditor` headers; dropdown label and separator |
| Shared rules | `features/auth/utils/credentials.ts` (zod: email, password rules, `safeNextPath`) |
| Client | `services/ai/api/api.ts`: 401 → "Your session has ended…" |
| Tests | `services/auth/__tests__/{password.test.ts,auth.db.test.ts}`, `features/auth/**/__tests__/*`, `app/api/__tests__/auth-required.test.ts`, route tests run as `TEST_USER` |
| Docs | README "Accounts and sign-in" |

## Try it

```bash
npm run db:up && npm run db:migrate
AI_MODE=mock npm run dev       # http://localhost:3000 → redirected to /sign-in → Create account
```

## Next: M3, real-time saving (40 min)

Decks move from `localStorage` to PostgreSQL per user: `GET/POST /api/decks`, `POST /api/decks/:id/ops` running the same `applyOperation` on the server with a version check, a debounced save queue, and the Saving… / Saved / Error indicator. **Question for M3:** should decks already in your browser's `localStorage` be imported into your account on first sign-in? The plan's default is *no import in this time box* (Q5). Say if you want it.

---

## Fix after review: "Sign-in is unavailable right now"

**What the message meant:** the server couldn't use the database. Four setup problems all produced this same message, and the real cause was only in the `npm run dev` terminal:

| Cause | Terminal said |
|---|---|
| `DATABASE_URL` port where nothing listens | `connect ECONNREFUSED` |
| `DATABASE_URL` on **5432** = the Mac's own PostgreSQL (`.env.local` copied before the 5433 change) | `role "app" does not exist` |
| Migrations not applied to that database | `relation "users" does not exist` |
| `DATABASE_URL` missing | `DATABASE_URL is not set` |

**A real bug made it worse:** the app cached its database pool for the life of the server process, so **fixing `.env.local` didn't help until `npm run dev` was restarted** (reproduced: 503 → fix URL → still 503).

**Fixes:**

| Fix | Where |
|---|---|
| The pool follows `DATABASE_URL`: when the URL changes, the old pool is closed and a new one created, so fixing `.env.local` works without a restart | `services/db/client.ts` (`getDb`) |
| **In development**, "unavailable" errors name the cause and the fix, e.g. *"[Development: localhost:5432 answered, but it is not this project's database (role "app" does not exist). Check the port in DATABASE_URL in .env.local: the project database uses 5433.]"*. **Production keeps only the public message.** | `unavailableMessage()`; used by sign-up, sign-in and the API guard. Screenshot: [`m2/6-dev-db-hint.png`](m2/6-dev-db-hint.png) |
| `npm run db:check` also checks that **all migrations are applied** ("0 of 2 migrations applied … Run: npm run db:migrate") | `scripts/db-check.mjs` |
| One hint module for scripts, tests and the app (moved from `scripts/lib/` to `services/db/connection-hints.mjs`) | |
| DB tests reset env stubs after every test (found while writing the new tests: one test's stubs leaked into the next) | `testing/db/test-db.ts` |

**Tests:** hint unit tests (including a Drizzle-wrapped error and "never prints the password"); DB tests "development says why, production doesn't" and "fixing DATABASE_URL works without restarting". **The restart test fails against the old pool code** (checked). Totals: `npm test` 266 · `test:db` 33 · typecheck and lint green.
