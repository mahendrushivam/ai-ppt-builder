import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { useActivityStore } from "@/features/ai/hooks/use-activity-store";
import { routerMock, setNavigation } from "@/testing/mocks/next-navigation";
import { deckEdited } from "@/testing/decks";
import { seedDecks } from "@/testing/stores";
import { AppShell } from "../AppShell";

vi.mock("next/navigation", () => import("@/testing/mocks/next-navigation"));

function renderShell(pathname: string, { collapsed = false } = {}) {
  setNavigation(pathname);
  const user = userEvent.setup();
  render(
    <AppShell initialCollapsed={collapsed}>
      <p>Page content</p>
    </AppShell>,
  );
  return { user };
}

beforeEach(() => {
  document.cookie = "sidebar=; Max-Age=0; Path=/";
});

describe("sidebar on Home and All presentations", () => {
  test("shows where the user is and the 10 most recent presentations, newest first", () => {
    const decks = Array.from({ length: 12 }, (_, index) => deckEdited(`Deck ${index + 1}`, index));
    seedDecks(...decks.toReversed());
    renderShell("/presentations");

    const sidebar = screen.getByRole("navigation", { name: "Sidebar" });
    expect(within(sidebar).getByRole("link", { name: /All presentations/ })).toHaveAttribute("aria-current", "page");
    expect(within(sidebar).getByRole("link", { name: /All presentations/ })).toHaveTextContent("12");
    const recents = within(sidebar).getByRole("list", { name: "Recent presentations" });
    expect(within(recents).getAllByRole("link").map((link) => link.textContent)).toEqual(decks.slice(0, 10).map((deck) => deck.title));
    expect(within(sidebar).getByRole("link", { name: "View all 12 →" })).toHaveAttribute("href", "/presentations");
  });

  test("links to AI provider settings on every page, marked as the current page there", async () => {
    const { user } = renderShell("/settings/ai");

    const link = within(screen.getByRole("navigation", { name: "Sidebar" })).getByRole("link", { name: "AI providers" });
    expect(link).toHaveAttribute("href", "/settings/ai");
    expect(link).toHaveAttribute("aria-current", "page");
    await user.click(screen.getByRole("button", { name: "Collapse sidebar (⌘\\)" }));
    expect(within(screen.getByRole("navigation", { name: "Sidebar" })).getByRole("link", { name: "AI providers" })).toHaveAttribute("aria-current", "page");
  });

  test("links to Model evaluation, marked as the current page there, expanded and collapsed", async () => {
    const { user } = renderShell("/evals");

    const link = within(screen.getByRole("navigation", { name: "Sidebar" })).getByRole("link", { name: "Model evaluation" });
    expect(link).toHaveAttribute("href", "/evals");
    expect(link).toHaveAttribute("aria-current", "page");
    await user.click(screen.getByRole("button", { name: "Collapse sidebar (⌘\\)" }));
    expect(within(screen.getByRole("navigation", { name: "Sidebar" })).getByRole("link", { name: "Model evaluation" })).toHaveAttribute("aria-current", "page");
  });

  test("marks a presentation the AI is working on in Recents, until the run ends", () => {
    const [roadmap, offsite] = [deckEdited("Roadmap", 1), deckEdited("Offsite", 0)];
    seedDecks(roadmap, offsite);
    useActivityStore.getState().startRun({ id: "run-1", deckId: offsite.id, kind: "generate", title: "Write 4 slides" });
    renderShell("/");

    const recents = within(screen.getByRole("list", { name: "Recent presentations" }));
    expect(recents.getByRole("link", { name: "Offsite (the AI is working on it)" })).toBeInTheDocument();
    expect(recents.getByRole("link", { name: "Roadmap" })).toBeInTheDocument();

    act(() => useActivityStore.getState().finishRun("run-1", "succeeded"));
    expect(recents.getByRole("link", { name: "Offsite" })).toBeInTheDocument();
  });

  test("collapses to a rail and remembers it; ⌘\\ or Ctrl+\\ expands it again", async () => {
    seedDecks(deckEdited("Q3 Roadmap", 1));
    const { user } = renderShell("/");

    await user.click(screen.getByRole("button", { name: "Collapse sidebar (⌘\\)" }));
    expect(screen.queryByRole("list", { name: "Recent presentations" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Expand sidebar (⌘\\)" })).toHaveAttribute("aria-expanded", "false");
    expect(document.cookie).toContain("sidebar=collapsed");

    await user.keyboard("{Control>}\\{/Control}");
    expect(screen.getByRole("list", { name: "Recent presentations" })).toBeInTheDocument();
    expect(document.cookie).toContain("sidebar=expanded");
  });

  test("'New presentation' starts from the prompt on Home, and ⌘K opens search", async () => {
    seedDecks();
    const { user } = renderShell("/presentations");

    await user.click(screen.getByRole("button", { name: "New presentation" }));
    expect(routerMock.push).toHaveBeenCalledWith("/?new=1");

    await user.keyboard("{Meta>}k{/Meta}");
    expect(routerMock.push).toHaveBeenCalledWith("/presentations?search=1");
  });
});

describe("sidebar in the editor", () => {
  test("is a rail; expanding shows it over the page, and Escape closes it", async () => {
    const deck = deckEdited("Q3 Roadmap", 1);
    seedDecks(deck);
    const { user } = renderShell(`/decks/${deck.id}`);

    expect(screen.queryByRole("list", { name: "Recent presentations" })).not.toBeInTheDocument();
    const expand = screen.getByRole("button", { name: "Expand sidebar (⌘\\)" });
    await user.click(expand);

    const recents = screen.getByRole("list", { name: "Recent presentations" });
    expect(within(recents).getByRole("link", { name: "Q3 Roadmap" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByText("Page content")).toBeInTheDocument(); // the editor stays where it was

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("list", { name: "Recent presentations" })).not.toBeInTheDocument();
    expect(expand).toHaveFocus();
  });

  test("the print view has no sidebar", () => {
    seedDecks();
    renderShell("/decks/deck_abcdefabcdef/print");
    expect(screen.queryByRole("navigation", { name: "Sidebar" })).not.toBeInTheDocument();
    expect(screen.getByText("Page content")).toBeInTheDocument();
  });
});

test("⌘K focuses the search box right away when All presentations is already open", async () => {
  seedDecks();
  const { user } = renderShell("/presentations");
  const search = document.createElement("input");
  search.id = "presentation-search";
  document.body.append(search);

  await user.keyboard("{Meta>}k{/Meta}");

  expect(search).toHaveFocus();
  expect(routerMock.push).not.toHaveBeenCalledWith("/presentations?search=1");
  search.remove();
});
