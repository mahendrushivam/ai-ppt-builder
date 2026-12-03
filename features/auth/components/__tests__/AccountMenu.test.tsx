import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { expect, test, vi } from "vitest";
import { routerMock } from "@/testing/mocks/next-navigation";
import { server } from "@/testing/msw/server";
import { AccountMenu } from "../AccountMenu";
import { CurrentUserProvider } from "../CurrentUserProvider";
import { PRIYA_EMAIL } from "@/testing/emails";

vi.mock("next/navigation", () => import("@/testing/mocks/next-navigation"));

const PRIYA = { id: "00000000-0000-4000-8000-000000000001", name: "Priya Sharma", email: PRIYA_EMAIL };

test("shows who is signed in and signs them out", async () => {
  let signedOut = false;
  server.use(
    http.post("*/api/auth/sign-out", () => {
      signedOut = true;
      return new HttpResponse(null, { status: 204 });
    }),
  );
  const user = userEvent.setup();
  render(
    <CurrentUserProvider user={PRIYA}>
      <AccountMenu />
    </CurrentUserProvider>,
  );

  await user.click(screen.getByRole("button", { name: "Account: Priya Sharma" }));
  expect(screen.getByText(PRIYA_EMAIL)).toBeInTheDocument();
  await user.click(screen.getByRole("menuitem", { name: "Sign out" }));

  await vi.waitFor(() => expect(routerMock.replace).toHaveBeenCalledWith("/sign-in"));
  expect(signedOut).toBe(true);
  expect(routerMock.refresh).toHaveBeenCalled();
});

test("renders nothing outside the signed-in app", () => {
  const { container } = render(<AccountMenu />);
  expect(container).toBeEmptyDOMElement();
});

test("links to the AI provider settings (Phase 2, M3b)", async () => {
  const user = userEvent.setup();
  render(
    <CurrentUserProvider user={PRIYA}>
      <AccountMenu />
    </CurrentUserProvider>,
  );

  await user.click(screen.getByRole("button", { name: "Account: Priya Sharma" }));

  expect(screen.getByRole("menuitem", { name: "AI providers and models" })).toHaveAttribute("href", "/settings/ai");
});
