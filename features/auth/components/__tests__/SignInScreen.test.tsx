import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse, type JsonBodyType } from "msw";
import { describe, expect, test, vi } from "vitest";
import { server } from "@/testing/msw/server";
import { SignInScreen } from "../SignInScreen";
import { PRIYA_EMAIL, testEmail } from "@/testing/emails";

function renderScreen(initialMode: "sign-in" | "create" = "sign-in") {
  const onSignedIn = vi.fn();
  render(<SignInScreen nextPath="/decks/deck_abcdefabcdef" initialMode={initialMode} onSignedIn={onSignedIn} />);
  return { onSignedIn, user: userEvent.setup() };
}

function mockAuthRoute(path: string, status: number, body: JsonBodyType, wait = 0) {
  const requests: unknown[] = [];
  server.use(
    http.post(`*/api/auth/${path}`, async ({ request }) => {
      requests.push(await request.json());
      if (wait) await delay(wait);
      return status === 204 ? new HttpResponse(null, { status }) : HttpResponse.json(body, { status });
    }),
  );
  return requests;
}

describe("signing in", () => {
  test("sends the credentials and goes on to the page the user wanted", async () => {
    const requests = mockAuthRoute("sign-in", 200, { user: { id: "00000000-0000-4000-8000-000000000001", name: "Priya", email: PRIYA_EMAIL } });
    const { onSignedIn, user } = renderScreen();

    await user.type(screen.getByLabelText("Email"), `  ${testEmail("Priya", "Acme.io")} `);
    await user.type(screen.getByLabelText("Password"), "correct horse battery");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(requests).toEqual([{ email: PRIYA_EMAIL, password: "correct horse battery", remember: true }]);
    expect(onSignedIn).toHaveBeenCalledWith("/decks/deck_abcdefabcdef");
  });

  test("shows the server's message when the email and password don't match", async () => {
    mockAuthRoute("sign-in", 401, { error: { code: "invalid_credentials", message: "That email and password don't match. Check them and try again." } });
    const { onSignedIn, user } = renderScreen();

    await user.type(screen.getByLabelText("Email"), PRIYA_EMAIL);
    await user.type(screen.getByLabelText("Password"), "wrong password");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("That email and password don't match.");
    expect(onSignedIn).not.toHaveBeenCalled();
  });

  test("checks the email before sending anything, and says so next to the field", async () => {
    const requests = mockAuthRoute("sign-in", 200, {});
    const { user } = renderScreen();

    await user.type(screen.getByLabelText("Email"), "not-an-email");
    await user.type(screen.getByLabelText("Password"), "whatever123");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    const email = screen.getByLabelText("Email");
    expect(email).toHaveAttribute("aria-invalid", "true");
    expect(email).toHaveAccessibleDescription("Enter a valid email address.");
    expect(requests).toEqual([]);
  });

  test("locks the form while the request runs, so it can't be sent twice", async () => {
    mockAuthRoute("sign-in", 200, { user: {} }, 200);
    const { user } = renderScreen();

    await user.type(screen.getByLabelText("Email"), PRIYA_EMAIL);
    await user.type(screen.getByLabelText("Password"), "correct horse battery");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    expect(screen.getByRole("button", { name: "Signing in…" })).toBeDisabled();
    expect(screen.getByLabelText("Email")).toBeDisabled();
  });

  test("can show and hide the password", async () => {
    const { user } = renderScreen();
    const password = screen.getByLabelText("Password");

    await user.click(screen.getByRole("button", { name: "Show password" }));
    expect(password).toHaveAttribute("type", "text");
    await user.click(screen.getByRole("button", { name: "Hide password" }));
    expect(password).toHaveAttribute("type", "password");
  });
});

describe("creating an account", () => {
  test("shows the password rules as they are met", async () => {
    const { user } = renderScreen("create");
    const rules = screen.getByRole("list", { name: "Password rules" });

    await user.type(screen.getByLabelText("Password"), "short");
    expect(within(rules).getByText(/At least 10 characters/)).toHaveTextContent("(not yet)");

    await user.type(screen.getByLabelText("Password"), " but long enough");
    expect(within(rules).getByText(/At least 10 characters/)).toHaveTextContent("(done)");
  });

  test("puts 'email already registered' next to the email field", async () => {
    mockAuthRoute("sign-up", 409, {
      error: { code: "email_taken", message: "An account with this email already exists. Sign in instead.", field: "email" },
    });
    const { onSignedIn, user } = renderScreen("create");

    await user.type(screen.getByLabelText("Name"), "Priya Sharma");
    await user.type(screen.getByLabelText("Email"), PRIYA_EMAIL);
    await user.type(screen.getByLabelText("Password"), "correct horse battery");
    await user.click(screen.getByRole("button", { name: "Create account" }));

    expect(await screen.findByText("An account with this email already exists. Sign in instead.")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
    expect(onSignedIn).not.toHaveBeenCalled();
  });
});
