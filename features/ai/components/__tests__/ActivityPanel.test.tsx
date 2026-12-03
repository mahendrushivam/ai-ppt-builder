import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test } from "vitest";
import type { PastRun } from "@/services/ai/api/api";
import { mockPastRuns } from "@/testing/msw/ai-routes";
import { useActivityStore } from "../../hooks/use-activity-store";
import { ActivityPanel } from "../ActivityPanel";

const DECK_ID = "deck_activity0001";

function pastRun(overrides: Partial<PastRun> = {}): PastRun {
  return {
    id: crypto.randomUUID(),
    kind: "chat",
    status: "succeeded",
    title: 'Chat: "Delete slide 3"',
    createdAt: "2026-05-04T10:00:00.000Z",
    finishedAt: "2026-05-04T10:00:04.000Z",
    steps: [
      { seq: 0, kind: "chat_round", status: "succeeded", label: "Reading the deck and planning the changes", durationMs: 3000 },
      { seq: 1, parentSeq: 0, kind: "tool_call", status: "succeeded", label: "Deleted slide 3.", durationMs: 5 },
    ],
    ...overrides,
  };
}

describe("ActivityPanel", () => {
  test("shows the runs the server kept, the latest one open and earlier ones on demand", async () => {
    mockPastRuns([
      pastRun({ id: "11111111-1111-4111-8111-111111111111", title: 'Chat: "Delete slide 3"', createdAt: "2026-05-04T10:05:00.000Z", finishedAt: "2026-05-04T10:05:04.000Z" }),
      pastRun({
        id: "22222222-2222-4222-8222-222222222222",
        kind: "generate",
        status: "partial",
        title: "Write 2 slides",
        steps: [
          { seq: 0, kind: "slide_generate", status: "succeeded", label: "Slide 1 · Intro", durationMs: 2000, attempts: 1 },
          { seq: 1, kind: "slide_generate", status: "failed", label: "Slide 2 · Pricing", durationMs: 9000, detail: "The AI's answer was still invalid after 2 tries." },
        ],
      }),
    ]);
    const user = userEvent.setup();
    render(<ActivityPanel deckId={DECK_ID} />);

    const latest = await screen.findByRole("list", { name: "Steps of this run" });
    expect(screen.getByRole("heading", { name: "Latest run" })).toBeInTheDocument();
    expect(within(latest).getByText("Reading the deck and planning the changes")).toBeInTheDocument();
    expect(within(latest).getByRole("list", { name: "Steps of Reading the deck and planning the changes" })).toHaveTextContent("Done: Deleted slide 3.");

    const earlier = screen.getByRole("region", { name: "Earlier runs" });
    expect(within(earlier).getByText("Write 2 slides").closest("summary")).toHaveTextContent("Partly done");
    await user.click(within(earlier).getByText("Write 2 slides"));
    expect(screen.getByRole("list", { name: "Steps of Write 2 slides" })).toHaveTextContent(
      "Failed: Slide 2 · Pricing9.0 sThe AI's answer was still invalid after 2 tries.",
    );
    expect(screen.getByText("AI activity is kept for 7 days.")).toBeInTheDocument();
  });

  test("shows a run of this tab live, with the slides still waiting, above the runs the server kept", async () => {
    mockPastRuns([pastRun({ title: 'Chat: "Add a pricing slide"' })]);
    render(<ActivityPanel deckId={DECK_ID} />);
    await screen.findByText('Chat: "Add a pricing slide"');

    const runId = crypto.randomUUID();
    act(() => {
      const activity = useActivityStore.getState();
      activity.startRun({ id: runId, deckId: DECK_ID, kind: "generate", title: "Write 2 slides", planned: ["Slide 1 · Intro", "Slide 2 · Pricing"] });
      activity.recordStep(runId, { seq: 0, kind: "slide_generate", status: "running", label: "Slide 1 · Intro" });
    });

    expect(screen.getByRole("heading", { name: "This run" })).toBeInTheDocument();
    const steps = screen.getByRole("list", { name: "Steps of this run" });
    expect(steps).toHaveTextContent("In progress: Slide 1 · Introworking…");
    expect(steps).toHaveTextContent("Waiting: Slide 2 · Pricingwaiting");
    expect(within(screen.getByRole("region", { name: "Earlier runs" })).getByText('Chat: "Add a pricing slide"')).toBeInTheDocument();

    act(() => useActivityStore.getState().finishRun(runId, "cancelled"));

    expect(screen.getByRole("heading", { name: "Latest run" })).toBeInTheDocument();
    // The step that was running when the user stopped is marked as skipped, and nothing waits any more.
    expect(screen.getByRole("list", { name: "Steps of this run" })).toHaveTextContent("Skipped: Slide 1 · IntroStopped");
    expect(screen.queryByText("Slide 2 · Pricing")).not.toBeInTheDocument();
  });

  test("explains that nothing happened yet, and says so when earlier runs can't be loaded", async () => {
    mockPastRuns([], { status: 503 });
    render(<ActivityPanel deckId={DECK_ID} />);

    expect(await screen.findByText("Earlier AI activity couldn't be loaded.")).toBeInTheDocument();
    expect(screen.getByText(/No AI activity yet/)).toBeInTheDocument();
  });

  test("only shows the runs of its own presentation", async () => {
    mockPastRuns([]);
    act(() => useActivityStore.getState().startRun({ id: crypto.randomUUID(), deckId: "deck_another00001", kind: "chat", title: 'Chat: "Elsewhere"' }));
    render(<ActivityPanel deckId={DECK_ID} />);

    expect(await screen.findByText(/No AI activity yet/)).toBeInTheDocument();
    expect(screen.queryByText('Chat: "Elsewhere"')).not.toBeInTheDocument();
  });
});
