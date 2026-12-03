import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";
import { CurrentUserProvider } from "@/features/auth/components/CurrentUserProvider";
import { TEST_USER } from "@/testing/mocks/auth";
import { deckMeta, mockDeckServer } from "@/testing/msw/decks";
import { deckEdited } from "@/testing/decks";
import { AllPresentations } from "../AllPresentations";
import { DeckPersistence } from "../DeckPersistence";

vi.mock("next/navigation", () => import("@/testing/mocks/next-navigation"));

function renderPage() {
  const user = userEvent.setup();
  render(
    <CurrentUserProvider user={TEST_USER}>
      <DeckPersistence />
      <AllPresentations focusSearch={false} />
    </CurrentUserProvider>,
  );
  return { user };
}

const titles = () => within(screen.getByRole("list", { name: "Presentations" })).getAllByRole("link", { name: /^[^C]/ }).map((link) => link.textContent);

describe("All presentations", () => {
  test("lists every presentation as a card, most recently edited first", async () => {
    mockDeckServer(deckEdited("Board update", 60), deckEdited("Q3 Roadmap", 1), deckEdited("Hiring plan", 5, { empty: true }));
    renderPage();

    await screen.findByText("3 presentations, saved to your account");
    expect(titles()).toEqual(["Q3 Roadmap", "Hiring plan", "Board update"]);
    expect(screen.getByText("Draft")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Continue →" })).toBeInTheDocument();
  });

  test("searches, filters drafts and sorts by name", async () => {
    mockDeckServer(deckEdited("Board update", 60), deckEdited("Q3 Roadmap", 1), deckEdited("Hiring plan", 5, { empty: true }));
    const { user } = renderPage();
    await screen.findByText("3 presentations, saved to your account");

    await user.type(screen.getByRole("searchbox", { name: "Search presentations" }), "board");
    expect(titles()).toEqual(["Board update"]);
    await user.clear(screen.getByRole("searchbox", { name: "Search presentations" }));

    await user.click(screen.getByRole("radio", { name: "Drafts 1" }));
    expect(titles()).toEqual(["Hiring plan"]);
    await user.click(screen.getByRole("radio", { name: "All 3" }));

    await user.selectOptions(screen.getByRole("combobox", { name: "Sort" }), "name");
    expect(titles()).toEqual(["Board update", "Hiring plan", "Q3 Roadmap"]);

    await user.type(screen.getByRole("searchbox", { name: "Search presentations" }), "nothing like this");
    expect(screen.getByText("No presentations match")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear search and filters" }));
    expect(titles()).toHaveLength(3);
  });

  test("shows 12 at a time", async () => {
    mockDeckServer(...Array.from({ length: 13 }, (_, index) => deckEdited(`Deck ${index + 1}`, index)));
    const { user } = renderPage();
    await screen.findByText("13 presentations, saved to your account");

    expect(titles()).toHaveLength(12);
    await user.click(screen.getByRole("button", { name: "Show 1 more" }));
    expect(titles()).toHaveLength(13);
  });

  test("renames and deletes from the card menu, saving to the server", async () => {
    const deck = deckEdited("Q3 Roadmap", 1);
    const deckServer = mockDeckServer(deck);
    const { user } = renderPage();
    await screen.findByText("1 presentation, saved to your account");

    await user.click(screen.getByRole("button", { name: "More actions for Q3 Roadmap" }));
    await user.click(screen.getByRole("menuitem", { name: "Rename" }));
    const field = screen.getByRole("textbox", { name: "Presentation title" });
    await user.clear(field);
    await user.type(field, "Q4 Plan{Enter}");
    await waitFor(() => expect(deckServer.saved.get(deck.id)?.deck.title).toBe("Q4 Plan"));

    await user.click(screen.getByRole("button", { name: "More actions for Q4 Plan" }));
    await user.click(screen.getByRole("menuitem", { name: "Delete" }));
    await user.click(within(screen.getByRole("dialog", { name: "Delete presentation?" })).getByRole("button", { name: "Delete presentation" }));

    expect(await screen.findByText("No presentations yet")).toBeInTheDocument();
    await waitFor(() => expect(deckServer.saved.has(deck.id)).toBe(false));
  });
});

describe("filtering by who created and who last edited", () => {
  test("separates the user's own work from the AI's, and says who made the last edit", async () => {
    mockDeckServer(
      { deck: deckEdited("Roadmap from a prompt", 1), meta: deckMeta({ createdWith: "ai", lastEditSource: "manual" }) },
      { deck: deckEdited("Board deck polished by AI", 2), meta: deckMeta({ createdWith: "manual", lastEditSource: "ai" }) },
      { deck: deckEdited("Hand-made notes", 3), meta: deckMeta() },
    );
    const { user } = renderPage();
    await screen.findByText("3 presentations, saved to your account");
    const createdBy = screen.getByRole("combobox", { name: "Created by" });
    const editedBy = screen.getByRole("combobox", { name: "Last edited by" });

    expect(within(createdBy).getAllByRole("option").map((option) => option.textContent)).toEqual(["Anyone", "You", "AI"]);
    expect(screen.getByText(/Edited .* by AI$/)).toBeInTheDocument();
    expect(screen.getByText("Created with AI")).toBeInTheDocument();

    await user.selectOptions(createdBy, "AI");
    expect(titles()).toEqual(["Roadmap from a prompt"]);
    await user.selectOptions(createdBy, "You");
    expect(titles()).toEqual(["Board deck polished by AI", "Hand-made notes"]);

    await user.selectOptions(editedBy, "AI");
    expect(titles()).toEqual(["Board deck polished by AI"]);
    await user.selectOptions(createdBy, "AI");
    expect(screen.getByText("No presentations match")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Clear search and filters" }));
    expect(titles()).toHaveLength(3);
  });

  test("shows who each presentation is for and its tone, and filters by audience", async () => {
    const forLeadership = (title: string, minutesAgo: number, tone: "formal" | "persuasive") => ({
      ...deckEdited(title, minutesAgo),
      brief: { audience: title === "Board update" ? "leadership" : "Leadership", tone, length: "balanced" as const },
    });
    mockDeckServer(
      forLeadership("Q3 Roadmap", 1, "formal"),
      forLeadership("Board update", 2, "persuasive"),
      { ...deckEdited("Onboarding", 3), brief: { audience: "New joiners", tone: "friendly", length: "brief" } },
      deckEdited("Blank one", 4),
    );
    const { user } = renderPage();
    await screen.findByText("4 presentations, saved to your account");

    const card = screen.getByRole("link", { name: "Onboarding" }).closest("li");
    expect(within(card as HTMLElement).getByRole("list", { name: "Details" })).toHaveTextContent("Audience: New joinersTone: Friendly");

    const audience = screen.getByRole("combobox", { name: "Audience" });
    expect(within(audience).getAllByRole("option").map((option) => option.textContent)).toEqual(["All", "Leadership", "New joiners"]);
    await user.selectOptions(audience, "Leadership");
    expect(titles()).toEqual(["Q3 Roadmap", "Board update"]);
    await user.selectOptions(audience, "All");
    expect(titles()).toHaveLength(4);
  });
});
