import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { POST as generate } from "@/app/api/ai/generate/route";
import { GET as models } from "@/app/api/ai/models/route";
import { GET as getSettings, PATCH as patchSettings } from "@/app/api/settings/ai/route";
import { POST as testKey } from "@/app/api/settings/ai/test/route";
import { createSession } from "@/services/auth/sessions";
import { userAiKeys, users } from "@/services/db/schema";
import { insertUser } from "@/testing/db/rows";
import { setupTestDb } from "@/testing/db/test-db";
import { testEmail } from "@/testing/emails";
import { mockProviderRounds, providerSse } from "@/testing/msw/providers";
import { server } from "@/testing/msw/server";

/*
 * Settings → AI providers end to end (Phase 2, M3b, checkpoint C2): real routes, the real session guard and the test
 * database; providers are mocked (MSW) and all keys are dummies.
 */

const db = setupTestDb();
const ORIGIN = "http://localhost:3000";
const USER_KEY = "gsk_user_own_key_1234";

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterAll(() => server.close());
beforeEach(() => {
  server.resetHandlers();
  vi.stubEnv("AI_KEYS_SECRET", "test-secret-that-is-long-enough-0123456789");
  vi.stubEnv("GROQ_API_KEY", "server-groq-key");
  vi.stubEnv("GEMINI_API_KEY", "");
});

async function signedIn(name: string) {
  const user = await insertUser(db, testEmail(name, "example.com"));
  const { token } = await createSession(db, user.id, true);
  return { user, cookie: `session=${token}` };
}

const request = (path: string, cookie: string, method = "GET", body?: unknown) =>
  new Request(`${ORIGIN}${path}`, {
    method,
    headers: { "content-type": "application/json", origin: ORIGIN, cookie },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

const patch = (cookie: string, body: unknown) => patchSettings(request("/api/settings/ai", cookie, "PATCH", body));
const groqOf = (settings: { providers: Array<{ id: string }> }) => settings.providers.find((provider) => provider.id === "groq");

describe("a user's own API key", () => {
  test("is saved encrypted, shown only as its last 4 characters, and never sent back", async () => {
    const { user, cookie } = await signedIn("alice");

    const response = await patch(cookie, { action: "saveKey", provider: "groq", apiKey: USER_KEY });
    const text = await response.text();

    expect(response.status).toBe(200);
    expect(text).not.toContain(USER_KEY);
    expect(groqOf(JSON.parse(text))).toMatchObject({ keySource: "user", keyLast4: "1234", keyUnreadable: false });
    const [row] = await db.select().from(userAiKeys).where(eq(userAiKeys.userId, user.id));
    expect(row.encryptedKey).toMatch(/^v1:/);
    expect(row.encryptedKey).not.toContain(USER_KEY);
    expect(await (await getSettings(request("/api/settings/ai", cookie))).text()).not.toContain(USER_KEY);
  });

  test("is used for that user's AI requests instead of the server's key; other users keep the server's", async () => {
    const alice = await signedIn("alice");
    const bob = await signedIn("bob");
    await patch(alice.cookie, { action: "saveKey", provider: "groq", apiKey: USER_KEY });
    const slide = providerSse("groq", [{ toolCall: { id: "c1", name: "create_slide", arguments: JSON.stringify({ layout: "title", title: "Q3" }) } }, { finish: "tool_calls" }]);
    const { requests } = mockProviderRounds("groq", slide);
    const body = { prompt: "Q3", outline: { deckTitle: "Q3", slides: [{ title: "Q3", layout: "title" }] }, outlineIndexes: [0], afterSlideId: null, model: "groq:openai/gpt-oss-120b" };

    await (await generate(request("/api/ai/generate", alice.cookie, "POST", body))).text();
    await (await generate(request("/api/ai/generate", bob.cookie, "POST", body))).text();

    expect(requests.map((recorded) => recorded.headers.get("authorization"))).toEqual([`Bearer ${USER_KEY}`, "Bearer server-groq-key"]);
  });

  test("copied into another user's row, it can't be read, and that user is told to save a key again", async () => {
    const alice = await signedIn("alice");
    const bob = await signedIn("bob");
    await patch(alice.cookie, { action: "saveKey", provider: "groq", apiKey: USER_KEY });
    const [row] = await db.select().from(userAiKeys).where(eq(userAiKeys.userId, alice.user.id));
    await db.insert(userAiKeys).values({ ...row, userId: bob.user.id });
    vi.spyOn(console, "error").mockImplementation(() => {});

    const bobSettings = await (await getSettings(request("/api/settings/ai", bob.cookie))).json();

    expect(groqOf(bobSettings)).toMatchObject({ keySource: "server", keyUnreadable: true });
  });

  test("can be removed, and is deleted with the account", async () => {
    const { user, cookie } = await signedIn("alice");
    await patch(cookie, { action: "saveKey", provider: "groq", apiKey: USER_KEY });

    expect(groqOf(await (await patch(cookie, { action: "removeKey", provider: "groq" })).json())).toMatchObject({ keySource: "server", keyLast4: null });
    await patch(cookie, { action: "saveKey", provider: "groq", apiKey: USER_KEY });
    await db.delete(users).where(eq(users.id, user.id));
    expect(await db.select().from(userAiKeys)).toEqual([]);
  });

  test("can't be saved without AI_KEYS_SECRET on the server", async () => {
    vi.stubEnv("AI_KEYS_SECRET", "");
    const { cookie } = await signedIn("alice");

    const response = await patch(cookie, { action: "saveKey", provider: "groq", apiKey: USER_KEY });

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "Saving API keys needs AI_KEYS_SECRET on the server. Ask your administrator." });
  });

  test("can be tested before saving it; a rejected key is explained", async () => {
    const { cookie } = await signedIn("alice");
    const { requests } = mockProviderRounds("groq", 401);
    vi.spyOn(console, "warn").mockImplementation(() => {});

    const result = await (await testKey(request("/api/settings/ai/test", cookie, "POST", { provider: "groq", apiKey: USER_KEY }))).json();

    expect(result).toEqual({ ok: false, message: "Groq rejected this key." });
    expect(requests[0].headers.get("authorization")).toBe(`Bearer ${USER_KEY}`);
  });
});

describe("a user's models and default", () => {
  test("their model list replaces the server's in the chooser, and can be reset", async () => {
    const { cookie } = await signedIn("alice");

    const saved = await (await patch(cookie, { action: "saveModels", provider: "groq", models: ["moonshotai/kimi-k2-instruct-0905", "openai/gpt-oss-120b", "openai/gpt-oss-120b"], fallbackModels: ["openai/gpt-oss-20b"] })).json();
    const listed = await (await models(request("/api/ai/models", cookie))).json();

    expect(groqOf(saved)).toMatchObject({ models: ["moonshotai/kimi-k2-instruct-0905", "openai/gpt-oss-120b"], fallbackModels: ["openai/gpt-oss-20b"], modelsSource: "user" });
    expect(listed.models.filter((model: { provider: string }) => model.provider === "groq").map((model: { key: string }) => model.key)).toEqual([
      "groq:moonshotai/kimi-k2-instruct-0905",
      "groq:openai/gpt-oss-120b",
    ]);
    expect(groqOf(await (await patch(cookie, { action: "resetModels", provider: "groq" })).json())).toMatchObject({ models: ["openai/gpt-oss-120b"], modelsSource: "server" });
  });

  test("their default model is where the chooser starts; a model they can't use is refused", async () => {
    const { cookie } = await signedIn("alice");

    const refused = await patch(cookie, { action: "setDefaultModel", model: "gemini:gemini-3.8-flash" });
    await patch(cookie, { action: "setDefaultModel", model: "groq:openai/gpt-oss-120b" });
    const listed = await (await models(request("/api/ai/models", cookie))).json();

    expect(refused.status).toBe(400);
    expect(listed.defaultModel).toBe("groq:openai/gpt-oss-120b");
  });

  test("another user sees none of it", async () => {
    const alice = await signedIn("alice");
    const bob = await signedIn("bob");
    await patch(alice.cookie, { action: "saveKey", provider: "groq", apiKey: USER_KEY });
    await patch(alice.cookie, { action: "saveModels", provider: "groq", models: ["moonshotai/kimi-k2-instruct-0905"], fallbackModels: [] });

    const bobSettings = await (await getSettings(request("/api/settings/ai", bob.cookie))).json();

    expect(groqOf(bobSettings)).toMatchObject({ keySource: "server", keyLast4: null, models: ["openai/gpt-oss-120b"], modelsSource: "server" });
  });

  test("the settings need a session", async () => {
    expect((await getSettings(request("/api/settings/ai", ""))).status).toBe(401);
    expect((await patch("", { action: "removeKey", provider: "groq" })).status).toBe(401);
  });
});
