import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";
import { CurrentUserProvider } from "@/features/auth/components/CurrentUserProvider";
import { routerMock } from "@/testing/mocks/next-navigation";
import { SlideVisual } from "@/features/ai/types";
import { mockOutlineRoute } from "@/testing/msw/ai-routes";
import { mockDeckServer } from "@/testing/msw/decks";
import { deckEdited } from "@/testing/decks";
import { useDecksStore } from "../../hooks/use-decks-store";
import { DeckPersistence } from "../DeckPersistence";
import { HomePage } from "../HomePage";
import { PRIYA_EMAIL } from "@/testing/emails";

vi.mock("next/navigation", () => import("@/testing/mocks/next-navigation"));

const PRIYA = { id: "00000000-0000-4000-8000-000000000001", name: "Priya Sharma", email: PRIYA_EMAIL };

function renderHome() {
  const user = userEvent.setup();
  render(
    <CurrentUserProvider user={PRIYA}>
      <DeckPersistence />
      <HomePage focusPrompt={false} />
    </CurrentUserProvider>,
  );
  return { user };
}

describe("Home", () => {
  test("greets the user and shows only the 3 most recent presentations, with a link to all", async () => {
    mockDeckServer(deckEdited("Oldest", 50), deckEdited("Newest", 1), deckEdited("Third", 20), deckEdited("Second", 10), deckEdited("Fourth", 30));
    renderHome();

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(/, Priya$/);
    const recent = await screen.findByRole("region", { name: "Recent presentations" });
    await waitFor(() => expect(within(recent).getAllByRole("listitem")).toHaveLength(3));
    expect(within(recent).getAllByRole("link", { name: /^(Newest|Second|Third)$/ }).map((link) => link.textContent)).toEqual(["Newest", "Second", "Third"]);
    expect(screen.getByRole("link", { name: "View all 5 →" })).toHaveAttribute("href", "/presentations");
  });

  test("starting from the prompt drafts an outline with the chosen audience, tone and length, and saves it as an outline draft", async () => {
    const deckServer = mockDeckServer();
    const outline = mockOutlineRoute({
      outline: { deckTitle: "Team Offsite", slides: [{ title: "Team Offsite", layout: "title", keyPoints: [], visual: SlideVisual.None }] },
    });
    const { user } = renderHome();
    await screen.findByText(/Your presentations will appear here/);

    await user.type(screen.getByLabelText("What is the presentation about?"), "Team offsite agenda");
    await user.selectOptions(screen.getByLabelText("Number of slides"), "4");
    await user.type(screen.getByLabelText("Audience"), "New joiners");
    await user.selectOptions(screen.getByLabelText("Tone"), "Friendly");
    await user.click(screen.getByRole("radio", { name: "Brief" }));
    await user.click(screen.getByRole("button", { name: "Draft outline" }));

    // Drafting starts before the editor has even opened.
    expect(routerMock.push).toHaveBeenCalledWith(expect.stringMatching(/^\/decks\/deck_[a-z0-9]+$/));
    const brief = { audience: "New joiners", tone: "friendly", length: "brief" };
    await waitFor(() => expect(outline.requests).toEqual([{ prompt: "Team offsite agenda", slideCount: 4, brief }]));

    // The outline is saved to the account as an outline draft, listed with "Continue outline".
    const deckId = String(routerMock.push.mock.calls[0][0]).split("/").at(-1) ?? "";
    await waitFor(() => expect(deckServer.saved.get(deckId)?.deck).toMatchObject({ title: "Team Offsite", brief, slides: [], plan: { prompt: "Team offsite agenda" } }));
    expect(deckServer.saved.get(deckId)?.meta.createdWith).toBe("ai");
    expect(await screen.findByRole("link", { name: "Continue outline →" })).toHaveAttribute("href", `/decks/${deckId}`);
  });

  test("can start a blank presentation instead", async () => {
    const deckServer = mockDeckServer();
    const { user } = renderHome();
    await screen.findByText(/Your presentations will appear here/);

    await user.click(screen.getByRole("button", { name: "+ Blank presentation" }));

    const [created] = useDecksStore.getState().decks;
    expect(created.slides).toEqual([]);
    expect(routerMock.push).toHaveBeenCalledWith(`/decks/${created.id}`);
    await waitFor(() => expect(deckServer.saved.has(created.id)).toBe(true));
  });
});
