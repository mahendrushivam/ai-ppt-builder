import { sql } from "drizzle-orm";
import { describe, expect, test } from "vitest";
import type { Deck } from "@/features/deck/types";
import { createSession } from "@/services/auth/sessions";
import { setupTestDb } from "@/testing/db/test-db";
import { insertUser, sampleDeck } from "@/testing/db/rows";
import { DELETE, PUT } from "../[deckId]/route";
import { GET } from "../route";
import { PRIYA_EMAIL, testEmail } from "@/testing/emails";

const db = setupTestDb();
const ORIGIN = "http://localhost:3000";

async function signedInAs(email: string) {
  const user = await insertUser(db, email);
  const { token } = await createSession(db, user.id, true);
  return `session=${token}`;
}

async function userIdOf(email: string) {
  const [row] = await db.execute<{ id: string }>(sql`select id from users where email = ${email}`).then((result) => result.rows);
  return row.id;
}

function request(method: string, path: string, cookie: string, body?: unknown) {
  return new Request(`${ORIGIN}${path}`, {
    method,
    headers: { "content-type": "application/json", origin: ORIGIN, cookie },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

const put = (cookie: string, deck: Deck, baseVersion: number | null, id = deck.id, source?: "manual" | "ai") =>
  PUT(request("PUT", `/api/decks/${id}`, cookie, { deck, baseVersion, source }), { params: Promise.resolve({ deckId: id }) });
type Listed = { deck: Deck; version: number; meta: { createdBy: { id: string; name: string } | null; updatedBy: unknown; createdWith: string; lastEditSource: string } };
const list = async (cookie: string) => (await (await GET(request("GET", "/api/decks", cookie))).json()) as { decks: Listed[] };

describe("saving decks", () => {
  test("creates a deck, then saves new versions of it", async () => {
    const priya = await signedInAs(PRIYA_EMAIL);
    const deck = sampleDeck("Q3 roadmap");

    expect(await (await put(priya, deck, null)).json()).toMatchObject({ version: 0 });
    const renamed = { ...deck, title: "Q3 roadmap (final)" };
    expect(await (await put(priya, renamed, 0)).json()).toMatchObject({ version: 1 });

    expect(await list(priya)).toMatchObject({ decks: [{ deck: renamed, version: 1 }] });
  });

  test("records who created and last edited it, and whether it was by hand or by the AI", async () => {
    const priya = await signedInAs(PRIYA_EMAIL);
    const priyaId = await userIdOf(PRIYA_EMAIL);
    const deck = sampleDeck("Started from a prompt");
    const me = { id: priyaId, name: "Priya Sharma" };

    const created = await (await put(priya, deck, null, deck.id, "ai")).json();
    expect(created.meta).toEqual({ createdBy: me, updatedBy: me, createdWith: "ai", lastEditSource: "ai" });

    const edited = await (await put(priya, { ...deck, title: "Edited by hand" }, 0, deck.id, "manual")).json();
    expect(edited.meta).toEqual({ createdBy: me, updatedBy: me, createdWith: "ai", lastEditSource: "manual" });

    const [listed] = (await list(priya)).decks;
    expect(listed.meta).toEqual({ createdBy: me, updatedBy: me, createdWith: "ai", lastEditSource: "manual" });
  });

  test("a deleted account leaves attribution as 'former member' instead of failing", async () => {
    const priya = await signedInAs(PRIYA_EMAIL);
    const deck = sampleDeck();
    await put(priya, deck, null);
    // A future collaborator's account is deleted: only the attribution goes, not the deck.
    await db.execute(sql`update decks set updated_by = null`);

    const [listed] = (await list(priya)).decks;
    expect(listed.meta.updatedBy).toBeNull();
    expect(listed.meta.createdBy).not.toBeNull();
  });

  test("refuses a save based on an old version and returns the saved copy instead", async () => {
    const priya = await signedInAs(PRIYA_EMAIL);
    const deck = sampleDeck();
    await put(priya, deck, null);
    await put(priya, { ...deck, title: "Saved in another tab" }, 0);

    const stale = await put(priya, { ...deck, title: "Edited in this tab" }, 0);

    expect(stale.status).toBe(409);
    expect(await stale.json()).toMatchObject({ error: { code: "conflict" }, current: { version: 1, deck: { title: "Saved in another tab" } } });
  });

  test("rejects an invalid deck, or one saved under another id", async () => {
    const priya = await signedInAs(PRIYA_EMAIL);
    const deck = sampleDeck();

    const broken = { ...deck, slides: [{ ...deck.slides[0], layout: "freeform" }] } as unknown as Deck;
    expect((await put(priya, broken, null)).status).toBe(400);
    expect((await put(priya, deck, null, "deck_aaaaaaaaaaaa")).status).toBe(400);
  });
});

describe("one user's decks are invisible to another", () => {
  test("listing, saving over and deleting", async () => {
    const priya = await signedInAs(PRIYA_EMAIL);
    const mallory = await signedInAs(testEmail("mallory", "evil.io"));
    const deck = sampleDeck("Priya's private deck");
    await put(priya, deck, null);

    expect(await list(mallory)).toEqual({ decks: [] });

    const overwrite = await put(mallory, { ...deck, title: "Hijacked" }, 0);
    expect(overwrite.status).toBe(404);
    const claim = await put(mallory, { ...deck, title: "Hijacked" }, null);
    expect(claim.status).toBe(409);
    expect((await claim.json()).current).toBeNull(); // nothing about Priya's deck leaks

    await DELETE(request("DELETE", `/api/decks/${deck.id}`, mallory), { params: Promise.resolve({ deckId: deck.id }) });
    expect((await list(priya)).decks.map((saved) => saved.deck.title)).toEqual(["Priya's private deck"]);
  });

  test("needs a session", async () => {
    expect((await GET(request("GET", "/api/decks", ""))).status).toBe(401);
  });
});

test("a deck that was changed outside the app is left out of the list", async () => {
  const priya = await signedInAs(PRIYA_EMAIL);
  const good = sampleDeck("Good");
  const bad = sampleDeck("Bad");
  await put(priya, good, null);
  await put(priya, bad, null);
  await db.execute(sql`update decks set doc = jsonb_set(doc, '{themeId}', '"neon"') where id = ${bad.id}`);

  expect((await list(priya)).decks.map((saved) => saved.deck.title)).toEqual(["Good"]);
});
