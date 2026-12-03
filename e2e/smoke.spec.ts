import { expect, test } from "@playwright/test";

/*
 * A smoke test of the screens from Phases 1–2 in each browser (added in M7 for the cross-browser run): create an
 * account through the form, start a blank presentation (no AI, so no provider is called), and open every screen in
 * the sidebar. Fails on any uncaught error in the page.
 */
test("existing screens: create an account, a blank presentation, and every screen in the sidebar", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto("/sign-in");
  await page.getByRole("tab", { name: "Create account" }).click();
  // Typed, as a user does (fill() skips React's change event in Firefox over WebDriver BiDi).
  await page.getByLabel("Name").pressSequentially("Priya Sharma");
  await page.getByLabel("Email").pressSequentially(`smoke-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@example.com`);
  await page.getByLabel("Password", { exact: true }).pressSequentially("correct horse battery");
  await page.getByRole("button", { name: "Create account" }).last().click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Priya");

  await page.getByRole("button", { name: "+ Blank presentation" }).click();
  await page.waitForURL(/\/decks\//);
  await expect(page.getByRole("button", { name: "Add slide" }).first()).toBeVisible();
  await expect.poll(() => page.getByText("Saved", { exact: true }).first().isVisible(), { timeout: 20_000 }).toBe(true);

  await page.goto("/presentations");
  await expect(page.getByRole("heading", { name: "All presentations", level: 1 })).toBeVisible();
  await expect(page.getByText("Untitled presentation").first()).toBeVisible();
  await page.goto("/documents");
  await expect(page.getByRole("heading", { name: "Documents", level: 1 })).toBeVisible();
  await page.goto("/evals");
  await expect(page.getByRole("heading", { name: "Model evaluation", level: 1 })).toBeVisible();
  await page.goto("/settings/ai");
  await expect(page.getByRole("heading", { name: "AI providers and models", level: 1 })).toBeVisible();
  expect(errors).toEqual([]);
});
