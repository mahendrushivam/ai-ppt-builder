import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { gradientPng } from "../testing/images";
import { createDocument, report, REPORT_SETTINGS, signUp, uploadImage } from "./helpers";

/** axe on the Phase 3 screens, light and dark: no serious or critical violations (as Phases 1–2 checked their screens). */
async function scan(page: Page, name: string) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  const serious = results.violations.filter((violation) => violation.impact === "serious" || violation.impact === "critical");
  expect(serious.map((violation) => `${name}: ${violation.id} (${violation.nodes.length}) ${violation.nodes[0]?.target.join(" ")}`)).toEqual([]);
}

for (const colorScheme of ["light", "dark"] as const) {
  test(`Phase 3 screens have no serious accessibility problems (${colorScheme})`, async ({ page }) => {
    test.setTimeout(180_000); // axe takes longer in Firefox and WebKit
    await page.emulateMedia({ colorScheme });
    await signUp(page);
    const assetId = await uploadImage(page, gradientPng(600, 360));
    const id = await createDocument(page, "Q3 Business Review", report(assetId), REPORT_SETTINGS);

    await page.goto("/documents");
    await expect(page.getByRole("heading", { name: "Q3 Business Review", level: 3 })).toBeVisible();
    await scan(page, "documents list");

    await page.goto(`/documents/${id}`);
    await expect(page.locator(".ProseMirror > .doc-page-gap").first()).toBeVisible();
    await scan(page, "editor");

    await page.getByRole("button", { name: "Page setup" }).click();
    await scan(page, "page setup");
    await page.getByRole("button", { name: "Close page setup" }).click();

    await page.locator(".ProseMirror .doc-chart").first().click();
    await expect(page.getByRole("complementary", { name: "Chart" })).toBeVisible();
    await scan(page, "chart panel");

    await page.getByRole("button", { name: "Insert image" }).click();
    await expect(page.getByRole("dialog", { name: "Insert image" })).toBeVisible();
    await scan(page, "image dialog");
    await page.getByRole("button", { name: "Cancel" }).click();

    await page.getByRole("button", { name: "Export PDF" }).click();
    await expect.poll(() => page.getByRole("dialog", { name: "Export PDF" }).getByText(/The exact PDF/).isVisible(), { timeout: 60_000 }).toBe(true);
    await scan(page, "export dialog");
  });
}
