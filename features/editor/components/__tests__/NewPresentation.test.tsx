import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "msw";
import { describe, expect, test, vi } from "vitest";
import { queueOutlineDraft } from "@/features/ai/hooks/outline-drafts";
import { AiStreamEventType, type Outline, type OutlineRequest, SlideGenerationStatus, SlideVisual } from "@/features/ai/types";
import { DeckPersistence } from "@/features/decks/components/DeckPersistence";
import { useDecksStore } from "@/features/decks/hooks/use-decks-store";
import { contentSlide } from "@/testing/fixtures";
import { mockGenerateRoute, mockOutlineRoute, mockPastRuns } from "@/testing/msw/ai-routes";
import { mockDeckServer } from "@/testing/msw/decks";
import { server } from "@/testing/msw/server";
import { DeckEditor } from "../DeckEditor";

vi.mock("next/navigation", () => import("@/testing/mocks/next-navigation"));

const DECK_ID = "deck_planned00001";

const outline: Outline = {
  deckTitle: "Q3 Roadmap",
  slides: [
    { title: "Q3 Roadmap", layout: "title", keyPoints: [], visual: SlideVisual.None },
    { title: "Priorities", layout: "content", keyPoints: ["Growth", "Platform"], visual: SlideVisual.None },
  ],
};

const request: OutlineRequest = {
  prompt: "Our Q3 roadmap",
  slideCount: 2,
  brief: { audience: "Leadership", tone: "formal", length: "brief" },
};

function openPlannedPresentation() {
  const deckServer = mockDeckServer();
  mockOutlineRoute({ outline });
  queueOutlineDraft(DECK_ID, request);
  const user = userEvent.setup();
  const view = render(
    <>
      <DeckPersistence />
      <DeckEditor deckId={DECK_ID} />
    </>,
  );
  return { user, deckServer, ...view };
}

describe("a presentation started from the Home prompt", () => {
  test("is saved as an outline draft when the outline arrives, and becomes the presentation when generated", async () => {
    const { user, deckServer } = openPlannedPresentation();

    expect(await screen.findByRole("heading", { name: "Review your storyboard" })).toBeInTheDocument();
    expect(screen.getByText("Outline draft")).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Steps" }).querySelector('[aria-current="step"]')).toHaveTextContent("Review outline");
    expect(within(screen.getByRole("list", { name: "Presentation settings" })).getAllByRole("listitem").map((chip) => chip.textContent)).toEqual([
      "For Leadership",
      "Formal",
      "Brief text",
    ]);
    await waitFor(() => expect(deckServer.saved.get(DECK_ID)?.deck).toMatchObject({ title: "Q3 Roadmap", slides: [], plan: { prompt: request.prompt } }));

    // Plan slide 2: a chart, and one more key point.
    await user.click(screen.getByRole("button", { name: "2 Priorities Content" }));
    const plan = within(screen.getByRole("complementary", { name: "Plan of slide 2" }));
    await user.click(plan.getByRole("radio", { name: "Chart" }));
    await user.click(plan.getByRole("button", { name: "Add a key point" }));
    await user.type(plan.getByLabelText("Key point 3"), "Mobile");
    expect(screen.getByText("2 slides · 1 chart")).toBeInTheDocument();
    // Every storyboard edit is saved to the account.
    await waitFor(() => expect(deckServer.saved.get(DECK_ID)?.deck.plan?.outline.slides[1]).toMatchObject({ visual: "chart", keyPoints: ["Growth", "Platform", "Mobile"] }));

    mockPastRuns();
    const { requests } = mockGenerateRoute([
      { type: AiStreamEventType.SlideProgress, outlineIndex: 0, status: SlideGenerationStatus.Generating },
      { type: AiStreamEventType.Operation, operation: { type: "slide.add", slide: { ...contentSlide("slide_one"), title: "Q3 Roadmap" }, afterSlideId: null } },
      { type: AiStreamEventType.SlideProgress, outlineIndex: 0, status: SlideGenerationStatus.Done, slideId: "slide_one" },
      { type: AiStreamEventType.SlideProgress, outlineIndex: 1, status: SlideGenerationStatus.Generating },
      { type: AiStreamEventType.Operation, operation: { type: "slide.add", slide: { ...contentSlide("slide_two"), title: "Priorities" }, afterSlideId: "slide_one" } },
      { type: AiStreamEventType.SlideProgress, outlineIndex: 1, status: SlideGenerationStatus.Done, slideId: "slide_two" },
      { type: AiStreamEventType.Done },
    ]);
    await user.click(screen.getByRole("button", { name: "Generate 2 slides" }));

    expect(await screen.findByText("Generated 2 slides")).toBeInTheDocument();
    expect(requests[0]).toMatchObject({
      brief: request.brief,
      outline: { slides: [{ title: "Q3 Roadmap" }, { title: "Priorities", visual: "chart", keyPoints: ["Growth", "Platform", "Mobile"] }] },
    });
    const [created] = useDecksStore.getState().decks;
    expect(created).toMatchObject({ id: DECK_ID, title: "Q3 Roadmap", brief: request.brief });
    expect(created.plan).toBeUndefined(); // no longer a draft
    await waitFor(() => expect(deckServer.saved.get(DECK_ID)?.deck.slides).toHaveLength(2));
    expect(deckServer.saved.get(DECK_ID)).toMatchObject({ deck: { brief: request.brief }, meta: { createdWith: "ai" } });
    expect(deckServer.saved.get(DECK_ID)?.deck.plan).toBeUndefined();

    // Generating is one undoable step: undoing it brings the outline draft back.
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(await screen.findByRole("heading", { name: "Review your storyboard" })).toBeInTheDocument();
    expect(useDecksStore.getState().decks[0]).toMatchObject({ slides: [], plan: { prompt: request.prompt } });
    await waitFor(() => expect(deckServer.saved.get(DECK_ID)?.deck.plan).toBeDefined()); // and saved again as a draft
  });

  test("keeps the storyboard and its edits when the editor is opened again", async () => {
    const { user, unmount } = openPlannedPresentation();
    await user.click(await screen.findByRole("button", { name: "2 Priorities Content" }));
    await user.clear(screen.getByLabelText("Slide title"));
    await user.type(screen.getByLabelText("Slide title"), "What we will do");
    unmount();

    render(<DeckEditor deckId={DECK_ID} />);

    expect(await screen.findByRole("button", { name: "2 What we will do Content" })).toBeInTheDocument();
  });

  test("starting over discards the outline draft but keeps the prompt and brief for another try", async () => {
    const { user, deckServer } = openPlannedPresentation();
    await screen.findByRole("heading", { name: "Review your storyboard" });
    await waitFor(() => expect(deckServer.saved.get(DECK_ID)?.deck.plan).toBeDefined());
    await user.click(screen.getByRole("button", { name: "Start over" }));

    expect(screen.getByRole("heading", { name: "This presentation has no slides" })).toBeInTheDocument();
    expect(screen.getByLabelText("What is the presentation about?")).toHaveValue(request.prompt);
    expect(screen.getByLabelText("Audience")).toHaveValue("Leadership");
    await waitFor(() => expect(deckServer.saved.get(DECK_ID)?.version).toBe(1));
    expect(deckServer.saved.get(DECK_ID)?.deck.plan).toBeUndefined();
  });
});

test("a new presentation can be started blank while its outline is being drafted", async () => {
  const deckServer = mockDeckServer();
  server.use(http.post("*/api/ai/outline", () => new Promise<never>(() => {}))); // still drafting
  queueOutlineDraft(DECK_ID, request);
  const user = userEvent.setup();
  render(
    <>
      <DeckPersistence />
      <DeckEditor deckId={DECK_ID} />
    </>,
  );
  expect(await screen.findByText("Draft")).toBeInTheDocument();
  expect(deckServer.saves()).toEqual([]); // nothing is saved while the outline is drafted

  await user.click(screen.getByRole("button", { name: "Cancel" }));
  await user.click(await screen.findByRole("button", { name: "Start with a blank presentation" }));

  expect(await screen.findByRole("heading", { name: "This presentation has no slides" })).toBeInTheDocument();
  await waitFor(() => expect(deckServer.saved.has(DECK_ID)).toBe(true));
});
