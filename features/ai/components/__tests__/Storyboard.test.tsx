import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { expect, test, vi } from "vitest";
import { type Outline, SlideVisual } from "../../types";
import { type EditableOutline, toEditableOutline } from "../../utils/outline-editing";
import { Storyboard } from "../Storyboard";

const outline: Outline = {
  deckTitle: "Q3 Roadmap",
  slides: [
    { title: "Q3 Roadmap", layout: "title", keyPoints: [], visual: SlideVisual.None },
    { title: "Priorities", layout: "content", keyPoints: ["Growth"], visual: SlideVisual.Table },
    { title: "Next steps", layout: "content", keyPoints: [], visual: SlideVisual.None },
  ],
};

function renderStoryboard() {
  const onGenerate = vi.fn();
  function Harness() {
    const [current, setCurrent] = useState<EditableOutline>(() => toEditableOutline(outline));
    return <Storyboard outline={current} brief={{ audience: "", tone: "neutral", length: "balanced" }} onChange={setCurrent} onGenerate={onGenerate} onStartOver={() => {}} />;
  }
  render(<Harness />);
  const cards = () => within(screen.getByRole("list", { name: "Planned slides" })).getAllByRole("button", { name: /^\d/ });
  const expectCards = (...names: string[]) => {
    expect(cards()).toHaveLength(names.length);
    cards().forEach((card, index) => expect(card).toHaveAccessibleName(names[index]));
  };
  return { user: userEvent.setup(), onGenerate, cards, expectCards };
}

test("reorders, adds and removes planned slides from the selected slide's plan", async () => {
  const { user, cards, expectCards } = renderStoryboard();
  expect(screen.getByText("For anyone")).toBeInTheDocument();

  await user.click(screen.getByRole("button", { name: "2 Priorities Content, with a table" }));
  await user.click(screen.getByRole("button", { name: "Move later" }));
  expectCards("1 Q3 Roadmap Title", "2 Next steps Content", "3 Priorities Content, with a table");
  expect(screen.getByRole("heading", { name: "Slide 3 of 3" })).toBeInTheDocument(); // the moved slide stays selected

  await user.click(screen.getByRole("button", { name: "Previous slide" }));
  await user.click(screen.getByRole("button", { name: "Add after" }));
  expect(screen.getByLabelText("Slide title")).toHaveFocus(); // ready to name the new slide
  await user.keyboard("Pricing");
  expect(cards()[2]).toHaveAccessibleName("3 Pricing Content");

  await user.click(screen.getByRole("button", { name: "Remove slide 3" }));
  expect(cards()).toHaveLength(3);
  expect(screen.getByText("3 slides · 1 table")).toBeInTheDocument();
});

test("can't generate while a slide has no title", async () => {
  const { user, onGenerate } = renderStoryboard();

  await user.clear(screen.getByLabelText("Slide title"));

  expect(screen.getByText("The presentation and every slide need a title.")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Generate 3 slides" })).toBeDisabled();
  await user.type(screen.getByLabelText("Slide title"), "Welcome");
  await user.click(screen.getByRole("button", { name: "Generate 3 slides" }));
  expect(onGenerate).toHaveBeenCalledOnce();
});
