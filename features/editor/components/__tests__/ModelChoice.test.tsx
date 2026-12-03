import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test } from "vitest";
import { ChatPanel } from "@/features/ai/components/ChatPanel";
import { type AiStreamEvent, AiStreamEventType, type Outline, SlideGenerationStatus, SlideVisual } from "@/features/ai/types";
import { contentSlide, deckWith } from "@/testing/fixtures";
import { mockChatRoute, mockGenerateRoute, mockOutlineRoute, mockPastRuns } from "@/testing/msw/ai-routes";
import { seedDecks } from "@/testing/stores";
import { DeckEditor } from "../DeckEditor";

/*
 * Phase 2 M3, checkpoint C: the model chosen in the prompt form (the same form as on Home) is sent with the outline,
 * every slide request and chat edits; the quota-switch warning is shown while slides are written.
 */

type User = ReturnType<typeof userEvent.setup>;

const outline: Outline = {
  deckTitle: "Q3 Roadmap",
  slides: [
    { title: "Q3 Roadmap", layout: "title", keyPoints: [], visual: SlideVisual.None },
    { title: "Pricing", layout: "content", keyPoints: ["Starter", "Pro"], visual: SlideVisual.None },
  ],
};

const warning = "Gemini 3.8 Flash has used up its quota. This run continues with Gemini 3.7 Flash (Gemini).";

async function chooseModel(user: User, current: string, next: RegExp, scope: HTMLElement = document.body) {
  await user.click(await within(scope).findByRole("button", { name: `AI model: ${current}. Change model` }));
  await user.click(screen.getByRole("menuitemradio", { name: next }));
}

describe("the chosen model", () => {
  test("is sent with the outline and every slide request, and a quota switch is shown while slides are written", async () => {
    const { requests: outlineRequests } = mockOutlineRoute({ outline });
    const { requests: generateRequests } = mockGenerateRoute([
      { type: AiStreamEventType.SlideProgress, outlineIndex: 0, status: SlideGenerationStatus.Generating },
      { type: AiStreamEventType.Warning, message: warning },
      { type: AiStreamEventType.Operation, operation: { type: "slide.add", slide: { ...contentSlide("slide_one"), title: "Q3 Roadmap" }, afterSlideId: null } },
      { type: AiStreamEventType.SlideProgress, outlineIndex: 0, status: SlideGenerationStatus.Done, slideId: "slide_one" },
      { type: AiStreamEventType.SlideProgress, outlineIndex: 1, status: SlideGenerationStatus.Generating },
      { type: AiStreamEventType.Operation, operation: { type: "slide.add", slide: { ...contentSlide("slide_two"), title: "Pricing" }, afterSlideId: "slide_one" } },
      { type: AiStreamEventType.SlideProgress, outlineIndex: 1, status: SlideGenerationStatus.Done, slideId: "slide_two" },
      { type: AiStreamEventType.Done },
    ] satisfies AiStreamEvent[]);
    mockPastRuns();
    const deck = deckWith();
    seedDecks(deck);
    const user = userEvent.setup();
    render(<DeckEditor deckId={deck.id} />);

    // The editor shows the chooser in the prompt form and in chat; both share one choice.
    const promptForm = screen.getByLabelText("What is the presentation about?").closest("form");
    if (!promptForm) throw new Error("The prompt form is missing.");
    await chooseModel(user, "Sarvam 105B (Sarvam)", /Gemini 3.8 Flash/, promptForm);
    expect(await screen.findAllByRole("button", { name: "AI model: Gemini 3.8 Flash (Gemini). Change model" })).toHaveLength(2);
    await user.type(screen.getByLabelText("What is the presentation about?"), "Our Q3 roadmap");
    await user.click(screen.getByRole("button", { name: "Draft outline" }));
    await user.click(await screen.findByRole("button", { name: "Generate 2 slides" }));

    expect(await screen.findByText("Generated 2 slides")).toBeInTheDocument();
    expect(screen.getByText(warning)).toBeInTheDocument();
    expect(outlineRequests[0]).toMatchObject({ prompt: "Our Q3 roadmap", model: "gemini:gemini-3.8-flash" });
    expect(generateRequests).toHaveLength(1);
    expect(generateRequests[0]).toMatchObject({ outlineIndexes: [0, 1], model: "gemini:gemini-3.8-flash" });
  });

  test("is shared with chat, where it can be changed too", async () => {
    const { requests } = mockChatRoute([{ type: AiStreamEventType.Message, text: "Done." }, { type: AiStreamEventType.Done }]);
    const deck = deckWith(contentSlide("slide_a"));
    seedDecks(deck);
    const user = userEvent.setup();
    render(<ChatPanel deckId={deck.id} selectedSlideId={null} />);

    await chooseModel(user, "Sarvam 105B (Sarvam)", /GPT-OSS 120B/);
    await user.type(screen.getByLabelText("Message to the AI"), "Shorten slide 1");
    await user.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByText("Done.")).toBeInTheDocument();
    expect(requests[0]).toMatchObject({ model: "groq:openai/gpt-oss-120b" });
  });

  test("without a choice, requests name no model and the server's default applies", async () => {
    const { requests } = mockChatRoute([{ type: AiStreamEventType.Message, text: "Done." }, { type: AiStreamEventType.Done }]);
    const deck = deckWith(contentSlide("slide_a"));
    seedDecks(deck);
    const user = userEvent.setup();
    render(<ChatPanel deckId={deck.id} selectedSlideId={null} />);

    await user.type(screen.getByLabelText("Message to the AI"), "Hi");
    await user.click(screen.getByRole("button", { name: "Send" }));

    expect(await screen.findByText("Done.")).toBeInTheDocument();
    expect(requests[0]).not.toHaveProperty("model");
  });
});
