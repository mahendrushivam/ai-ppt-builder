import { http, HttpResponse } from "msw";
import type { Deck } from "@/features/deck/types";
import type { DeckMeta, EditSource } from "@/services/decks/api";
import { TEST_USER } from "@/testing/mocks/auth";
import { server } from "./server";

type SaveBody = { deck: Deck; baseVersion: number | null; source?: EditSource; createdWith?: EditSource };

const ME = { id: TEST_USER.id, name: TEST_USER.name };

/** Attribution for a seeded deck: created and last edited by the signed-in test user, by hand, unless overridden. */
export function deckMeta(overrides: Partial<DeckMeta> = {}): DeckMeta {
  return { createdBy: ME, updatedBy: ME, createdWith: "manual", lastEditSource: "manual", ...overrides };
}

/**
 * An in-memory `/api/decks` for component tests, with the real server's rules: saves name the
 * version they're based on, a stale save gets 409 with the saved copy, and saves record who made
 * them and whether by hand or by the AI. Records every request.
 */
export function mockDeckServer(...initial: (Deck | { deck: Deck; meta: DeckMeta })[]) {
  const saved = new Map(
    initial.map((entry) => {
      const { deck, meta } = "deck" in entry ? entry : { deck: entry, meta: deckMeta() };
      return [deck.id, { deck, version: 0, meta }];
    }),
  );
  const requests: { method: string; id?: string; body?: SaveBody }[] = [];
  server.use(
    http.get("*/api/decks", () => {
      requests.push({ method: "GET" });
      return HttpResponse.json({ decks: [...saved.values()] });
    }),
    http.put("*/api/decks/:id", async ({ params, request }) => {
      const id = String(params.id);
      const body = (await request.json()) as SaveBody;
      requests.push({ method: "PUT", id, body });
      const current = saved.get(id) ?? null;
      if (body.baseVersion !== (current ? current.version : null)) {
        return HttpResponse.json({ error: { code: "conflict", message: "Changed elsewhere." }, current }, { status: 409 });
      }
      const source = body.source ?? "manual";
      const meta: DeckMeta = current
        ? { ...current.meta, updatedBy: ME, lastEditSource: source }
        : deckMeta({ createdWith: body.createdWith ?? source, lastEditSource: source });
      const version = current ? current.version + 1 : 0;
      saved.set(id, { deck: body.deck, version, meta });
      return HttpResponse.json({ version, meta });
    }),
    http.delete("*/api/decks/:id", ({ params }) => {
      requests.push({ method: "DELETE", id: String(params.id) });
      saved.delete(String(params.id));
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return { saved, requests, saves: () => requests.filter((entry) => entry.method === "PUT") };
}
