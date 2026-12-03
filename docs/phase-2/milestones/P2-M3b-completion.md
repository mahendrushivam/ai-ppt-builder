# Phase 2 · M3b — Provider settings per user: completion report

Status: **✅ complete, waiting for your manual review before M4** · Branch: `phase-2` · Plan: [06 §4.1 M3b](../06-phase-2-plan.md#m3b--provider-settings-per-user--60-min--review-6)
Time box: ≈ 60 min (inserted in review 6) · Actual: **≈ 27 min** (12:28:11 → 12:55 UTC). Total Phase 2 work so far is
≈ 77 min against the 5-hour box (M0–M3 planned 145 min).

**What you asked for:** users configure providers, API keys and models in the app, without env files, following the
reference mock (P2-04). Also: Gemini 3.8 Flash felt slow, and Groq needs a better model.

## Checkpoint C2

| Criterion (from plan) | Result | Evidence |
|---|---|---|
| A user **without env keys** saves a Groq key and models in the app and builds with them | ✅ | In the real app (no provider keys in env): key saved, Kimi K2 added with one click, default set; the chooser on Home then lists the user's Groq models and starts from their default. DB test: that user's AI request goes to Groq with **their** key, while another user's request uses the server's key |
| Keys never come back to the browser | ✅ | `GET`/`PATCH` responses and the page contain only the last 4 characters (DB tests check the response text; the browser check found the key nowhere in the page) |
| Keys are encrypted in the database | ✅ | `user_ai_keys.encrypted_key` = `v1:` + AES-256-GCM ciphertext; the plain key isn't in it (checked in a DB test and with `psql` on the dev database) |
| Keys are bound to the user | ✅ | A row copied to another user doesn't decrypt; that user sees *Saved key can't be read: save it again*. **Mutation check:** removing the user/provider binding fails this test and a unit test |
| Gates | ✅ | `npm test` **68 files / 385** (363 + 22 new) · `npm run test:db` **59** (49 + 10 new) · typecheck 0 · lint 0 · build ✅ · dev log clean |

Screenshots (real app, mock AI, no provider keys in env):
[settings page](p2-m3b/1-settings-page.png) · [Groq key, models and default saved](p2-m3b/2-settings-groq-key-and-models.png) ·
[the chooser with the user's models and default](p2-m3b/3-home-chooser-with-user-models.png)

![Settings](p2-m3b/2-settings-groq-key-and-models.png)

## What users get (Settings → AI providers and models, `/settings/ai`)

Reached from the **account menu** (*AI providers and models*) and from the chooser (*Manage providers and models*).

- **Default model** for the account: the chooser starts with it. *The server's default* remains an option.
- **Per provider (Sarvam, Groq, Gemini):**
  - **Key status:** *Your key ••••1234*, *The server's key*, *Not set up*, or *Saved key can't be read*.
  - **API key field:** write-only (password field, cleared after saving), with **Save key**, **Test connection** (works
    before saving) and **Remove key**. Test connection sends one tiny request and answers in plain words: *Connected*,
    *rejected this key*, *doesn't offer this model to the key*, *rate limiting it right now*.
  - **Models** (first = the provider's default) and **Fallback models**, with **one-click suggestions** from the
    provider's model list, each with a short note. *Use the server's models* undoes the override.
- **Precedence:** the user's key and models replace the environment's **for that user only**; without them, the
  environment applies as before. `npm run eval` keeps using the environment only.
- The chooser's *Not configured* rows now say "add a Groq key in AI provider settings".

## Security

| Point | How |
|---|---|
| Encryption at rest | AES-256-GCM (Node's built-in `crypto`, no new dependency), key derived from the server secret **`AI_KEYS_SECRET`** (≥ 32 characters). Without it, keys can't be saved and the page says so; model lists still work |
| Bound to user and provider | The user id and provider are the cipher's additional authenticated data |
| Never returned or logged | Responses carry only `keyLast4`; the connection test logs only the HTTP status (a test checks the key isn't in the log) |
| Separate table | `user_ai_keys` is read only by the server-side configuration; settings and keys are separate tables |
| Deleted with the account | Foreign key `ON DELETE CASCADE` (DB test) |
| Request safety | All changes are same-origin `PATCH`/`POST` behind the session guard; inputs are validated with zod (key format, model ids, list sizes) |

## What changed

| File | Change |
|---|---|
| `services/db/schema.ts`, `drizzle/0004_user_ai_settings.sql` | **New tables** `user_ai_settings` (default model, per-provider model lists as validated JSON) and `user_ai_keys` (encrypted key, last 4), with checks. **Run `npm run db:migrate`** |
| `services/ai/providers/secrets.ts` | **New.** Encryption, decryption, `canStoreKeys` |
| `services/db/ai-settings.ts` | **New.** Reads (validated) and writes of the user's settings and keys |
| `services/ai/providers/config.ts` | `mergeUserConfig`: a user's keys and lists over the environment; a stale user default never breaks anything |
| `services/ai/providers/user-config.ts` | **New.** Per-user configuration for every AI request; falls back to the environment if the database can't be read |
| `services/ai/providers/settings.ts`, `connection-test.ts` | **New.** The page's data, the allowed changes, model suggestions, the connection test |
| `app/api/settings/ai/route.ts`, `…/test/route.ts` | **New.** `GET`/`PATCH` settings, `POST` test |
| AI routes, `GET /api/ai/models`, client | Use the signed-in user's configuration (their keys, models and default) |
| `features/settings/components/AiProviderSettings.tsx`, `app/(app)/settings/ai/page.tsx` | **New page** |
| `AccountMenu.tsx`, `ModelPicker.tsx` | Links to the settings; new *Not configured* wording |
| `services/ai/providers/models.ts` | Readable names for the suggested models (e.g. "Kimi K2 Instruct") |
| `.env.example` | `AI_KEYS_SECRET` |

## The two model findings

- **Gemini 3.8 Flash is slow.** Google's SDK shows Gemini 3.7/3.8 Flash can't lower thinking below `low`, while
  **3.5/3.6 Flash go down to `minimal`**, which is the likely speed difference. Suggested in Settings:
  `gemini-3.5-flash` (and `gemini-3.5-flash-lite`).
- **A better Groq model.** `openai/gpt-oss-120b` always spends reasoning tokens. Suggested first:
  **`moonshotai/kimi-k2-instruct-0905`** (built for tool use, no reasoning step), also `openai/gpt-oss-20b` and
  `llama-3.3-70b-versatile`.
- **Defaults unchanged on purpose:** nobody has timed these on your keys yet. You can switch in Settings in seconds,
  and M4–M6 measure speed and quality properly. Say the word and I'll change the env defaults too.

## Please check manually (about 10 minutes)

```bash
git pull && npm ci && npm run db:migrate
# in .env.local: AI_KEYS_SECRET=$(openssl rand -base64 32), and remove GROQ_API_KEY / GEMINI_API_KEY to test the
# "no env keys" case
npm run dev
```

1. Account menu → **AI providers and models**. Paste your Groq key → **Test connection** → **Save key**. The field
   clears and the badge shows *Your key ••••xxxx*.
2. Add **Kimi K2** (and/or **gemini-3.5-flash** with your Gemini key) with the suggestion buttons → **Save models**.
3. Set a **default model**. On Home, the chooser starts there and lists your models. Build a deck with Kimi K2 and
   with Gemini 3.5 Flash and compare the speed with 3.8 Flash.
4. Optional: in `psql`, `select provider, last4, left(encrypted_key, 20) from user_ai_keys;` shows only ciphertext.

## Decisions for your review

1. **Change the env defaults** to `moonshotai/kimi-k2-instruct-0905` (Groq) and `gemini-3.5-flash` (Gemini) after
   your check? *Assumption: keep the current defaults until you decide.*
2. **Evaluation models:** evaluate the users' suggested models too (Kimi K2, Gemini 3.5 Flash) alongside the defaults
   in M4–M5? *Assumption: yes, through `EVAL_MODELS`, so the dashboard compares them.*

## Next (after your review): M4 · Evaluation pipeline core (50 min)

Unchanged from the plan, except the migration is now `0005_eval_runs` (`0004` is these settings).
