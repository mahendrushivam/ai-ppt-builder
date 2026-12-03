import { act, renderHook, waitFor } from "@testing-library/react";
import { delay, http, HttpResponse } from "msw";
import { StrictMode } from "react";
import { expect, test } from "vitest";
import { type Outline, SlideVisual } from "@/features/ai/types";
import { useDecksStore } from "@/features/decks/hooks/use-decks-store";
import { server } from "@/testing/msw/server";
import { seedDecks } from "@/testing/stores";
import { queueOutlineDraft } from "../outline-drafts";
import { GenerationStep, useGeneration } from "../use-generation";

const outline: Outline = {
  deckTitle: "Quarterly Sales Review",
  slides: [{ title: "Quarterly Sales Review", layout: "title", keyPoints: [], visual: SlideVisual.None }],
};
const request = { prompt: "Quarterly sales review", slideCount: 1, brief: { audience: "Regional leads", tone: "formal" as const, length: "brief" as const } };

function slowOutlineRoute() {
  seedDecks(); // signed in, presentations loaded

  const requests: unknown[] = [];
  server.use(
    http.post("*/api/ai/outline", async ({ request: incoming }) => {
      requests.push({ body: await incoming.json(), deckId: incoming.headers.get("x-deck-id") });
      await delay(50);
      return HttpResponse.json({ outline });
    }),
  );
  return requests;
}

test("a draft started on Home survives the editor remounting before it finishes, and is requested once", async () => {
  const requests = slowOutlineRoute();
  queueOutlineDraft("deck_queuedaaaaaa", request);

  // A slow first load: the editor mounts, is replaced before the outline arrives, and mounts again
  // (in StrictMode, which mounts effects twice).
  const first = renderHook(() => useGeneration("deck_queuedaaaaaa"));
  expect(first.result.current.state).toMatchObject({ step: GenerationStep.DraftingOutline, request });
  first.unmount();
  const second = renderHook(() => useGeneration("deck_queuedaaaaaa"), { wrapper: StrictMode });

  await waitFor(() => expect(second.result.current.state.step).toBe(GenerationStep.ReviewingOutline));
  expect(second.result.current.state).toMatchObject({ outline: { deckTitle: "Quarterly Sales Review" } });
  expect(requests).toHaveLength(1);
  // The run is logged under the new presentation, so it shows in its Activity tab.
  expect(requests[0]).toEqual({ body: request, deckId: "deck_queuedaaaaaa" });
  // Saved as an outline draft, named after the outline, with the brief.
  expect(useDecksStore.getState().decks[0]).toMatchObject({
    id: "deck_queuedaaaaaa",
    title: "Quarterly Sales Review",
    brief: request.brief,
    slides: [],
    plan: { prompt: request.prompt, outline: { deckTitle: "Quarterly Sales Review" } },
  });
});

test("a draft is saved even when the editor was closed before the outline arrived", async () => {
  slowOutlineRoute();
  queueOutlineDraft("deck_queueddddddd", request);
  const editor = renderHook(() => useGeneration("deck_queueddddddd"));
  editor.unmount();

  await waitFor(() => expect(useDecksStore.getState().decks.map((deck) => deck.id)).toEqual(["deck_queueddddddd"]));
  expect(useDecksStore.getState().decks[0].plan?.outline.slides).toHaveLength(1);
});

test("cancelling a queued draft goes back to the prompt, keeping what was typed", async () => {
  slowOutlineRoute();
  queueOutlineDraft("deck_queuedbbbbbb", request);
  const { result } = renderHook(() => useGeneration("deck_queuedbbbbbb"));

  act(() => result.current.cancel());

  await waitFor(() => expect(result.current.state).toEqual({ step: GenerationStep.Prompt, request, error: null }));
});

test("survives this module being re-run (development hot reload) and a page reload mid-draft", async () => {
  const requests = slowOutlineRoute();
  queueOutlineDraft("deck_queuedcccccc", request);
  // A page reload loses the in-memory draft; only the saved prompt remains.
  (globalThis as { __queuedOutlineDrafts?: Map<string, unknown> }).__queuedOutlineDrafts?.delete("deck_queuedcccccc");

  const { result } = renderHook(() => useGeneration("deck_queuedcccccc"));
  expect(result.current.state).toMatchObject({ step: GenerationStep.DraftingOutline, request });

  await waitFor(() => expect(result.current.state.step).toBe(GenerationStep.ReviewingOutline));
  expect(requests).toHaveLength(2); // the original, and the restart after the "reload"
  expect(sessionStorage.getItem("ai-ppt-builder:outline-draft:deck_queuedcccccc")).toBeNull();
});
