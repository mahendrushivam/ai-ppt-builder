import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { gradientPng } from "../testing/images";
import { createDocument, pasteHtml, report, REPORT_SETTINGS, signUp, uploadImage } from "./helpers";

test.beforeEach(async ({ page }) => {
  await signUp(page);
});

test("write and style a new document; it autosaves, reopens identical and shows in the list", async ({ page }) => {
  await page.goto("/documents");
  await expect(page.getByRole("heading", { name: "No documents yet" })).toBeVisible();
  await page.getByRole("button", { name: /New document/ }).first().click();
  await page.waitForURL(/\/documents\/doc_/);
  const editor = page.getByRole("textbox", { name: "Document text" });
  await editor.click();
  await page.getByLabel("Paragraph style").selectOption("title");
  await page.keyboard.type("Quarterly report");
  await page.keyboard.press("Enter");
  await page.getByLabel("Paragraph style").selectOption("h1");
  await page.keyboard.type("Summary");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Revenue grew ");
  await page.keyboard.press("Control+b");
  await page.keyboard.type("12%");
  await page.keyboard.press("Control+b");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Bulleted list" }).click();
  await page.keyboard.type("First point");
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();

  await page.reload();
  await expect(page.locator(".ProseMirror p[data-variant=title]")).toHaveText("Quarterly report");
  await expect(page.locator(".ProseMirror h1")).toHaveText("Summary");
  await expect(page.locator(".ProseMirror strong")).toHaveText("12%");
  await expect(page.locator(".ProseMirror ul li")).toHaveText("First point");
  // An untitled document takes its first line as its name.
  await expect(page.getByLabel("Document title")).toHaveValue("Quarterly report");

  await page.goto("/documents");
  await expect(page.getByRole("heading", { name: "Quarterly report", level: 3 })).toBeVisible();
});

test("paste from Word keeps the structure and says what it left out", async ({ page }) => {
  await page.goto("/documents");
  await page.getByRole("button", { name: /New document/ }).first().click();
  await page.waitForURL(/\/documents\/doc_/);
  await page.getByRole("textbox", { name: "Document text" }).click();
  const html = readFileSync("features/documents/editor/__tests__/fixtures/word-clipboard.html", "utf8");
  await pasteHtml(page, html);
  await expect(page.getByText("Pasted from Word.")).toBeVisible();
  await expect(page.getByText(/Not kept: footnote/)).toBeVisible();
  await expect(page.locator(".ProseMirror ul ul li")).toHaveText("Re-assessed every year");
  await expect(page.locator(".ProseMirror ol li")).toHaveCount(2);
  await expect(page.locator(".ProseMirror td[colspan='2']")).toHaveCount(1);
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
});

test("tables, images and charts", async ({ page }) => {
  await page.goto("/documents");
  await page.getByRole("button", { name: /New document/ }).first().click();
  await page.waitForURL(/\/documents\/doc_/);
  await page.getByRole("textbox", { name: "Document text" }).click();

  await page.getByRole("button", { name: "Insert table" }).click();
  await expect(page.getByRole("toolbar", { name: "Table" })).toBeVisible();
  await page.getByRole("button", { name: "+ Row below" }).click();
  const cells = page.locator(".ProseMirror td");
  await cells.nth(0).click();
  await cells.nth(1).click({ modifiers: ["Shift"] });
  await page.getByRole("button", { name: "Merge cells" }).click();
  await expect(page.locator(".ProseMirror td[colspan='2']")).toHaveCount(1);

  await page.keyboard.press("Control+End");
  await page.getByRole("button", { name: "Insert image" }).click();
  const dialog = page.getByRole("dialog", { name: "Insert image" });
  await dialog.locator("input[type=file]").setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: gradientPng(400, 250) });
  await dialog.getByRole("button", { name: "Insert image" }).click();
  await expect(dialog.getByRole("alert")).toHaveText(/Describe the image/);
  await dialog.getByLabel("Alt text").pressSequentially("A gradient test image"); // typed, as a user does (fill() skips React's change event in Firefox over WebDriver BiDi)
  await dialog.getByRole("button", { name: "Insert image" }).click();
  await expect(page.locator(".ProseMirror figure.doc-image img")).toHaveAttribute("alt", "A gradient test image");

  await page.getByRole("button", { name: "Insert chart" }).click();
  const chartPanel = page.getByRole("complementary", { name: "Chart" });
  await expect(chartPanel).toBeVisible();
  await chartPanel.getByLabel("Chart type").selectOption("line");
  await chartPanel.getByLabel("Caption").pressSequentially("Figure 1. Revenue by quarter.");
  await expect(page.locator(".ProseMirror .recharts-line")).toHaveCount(1);
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();

  await page.reload();
  await expect(page.locator(".ProseMirror td[colspan='2']")).toHaveCount(1);
  // Images load lazily: bring it into view first.
  await page.locator(".ProseMirror figure.doc-image img").scrollIntoViewIfNeeded();
  await expect.poll(() => page.locator(".ProseMirror figure.doc-image img").evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(400);
  await expect(page.locator(".ProseMirror .doc-chart figcaption")).toHaveText("Figure 1. Revenue by quarter.");
});

test("page gaps like Word, and the 25-page limit pauses saving without losing anything", async ({ page }) => {
  const assetId = await uploadImage(page, gradientPng(600, 360));
  const id = await createDocument(page, "Q3 Business Review", report(assetId), REPORT_SETTINGS);
  await page.goto(`/documents/${id}`);
  const gaps = page.locator(".ProseMirror > .doc-page-gap");
  await expect(gaps.first()).toBeVisible();
  const pages = await settledPages(page);
  expect(pages).toBeGreaterThanOrEqual(3);
  await expect(gaps.first()).toContainText(`Page 1 of ${pages}`);
  await expect(gaps.first()).toContainText("Q3 2026");
  // Zoom only scales the drawing: the same pages at every zoom, and clicks still land where they point.
  for (const zoom of ["75", "150"]) {
    await page.getByRole("combobox", { name: "Zoom" }).selectOption(zoom);
    await page.waitForTimeout(800);
    await expect(gaps).toHaveCount(pages - 1);
  }
  await page.locator(".ProseMirror h1").first().click();
  await page.keyboard.press("End");
  await page.keyboard.type("!");
  await expect(page.locator(".ProseMirror h1").first()).toHaveText("1. Regional performance!");
  await page.keyboard.press("Backspace");
  await page.getByRole("combobox", { name: "Zoom" }).selectOption("100");

  await page.getByRole("textbox", { name: "Document text" }).click();
  await page.keyboard.press("Control+End");
  for (let index = 0; index < 26; index++) await page.keyboard.press("Control+Enter");
  await expect(page.getByText(/Documents can have up to 25/)).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Not saved: over 25 pages" })).toBeVisible();
  for (let index = 0; index < 26; index++) await page.keyboard.press("Control+z");
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
  await expect(gaps).toHaveCount(pages - 1);
});

/** Firefox driven over WebDriver BiDi (E2E_FIREFOX_PATH), which Playwright supports with a few gaps. */
const firefoxOverBidi = () => test.info().project.name === "firefox" && Boolean(process.env.E2E_FIREFOX_PATH);

/** The editor's page count once the page gaps have stopped moving (fonts, images and charts load after the text). */
async function settledPages(page: Page): Promise<number> {
  const gaps = page.locator(".ProseMirror > .doc-page-gap");
  let previous = -1;
  for (;;) {
    const count = await gaps.count();
    if (count === previous) return count + 1;
    previous = count;
    await page.waitForTimeout(750);
  }
}

test("Export PDF: the worker makes the exact PDF (same pages as the editor), which downloads", async ({ page }) => {
  const assetId = await uploadImage(page, gradientPng(600, 360));
  const id = await createDocument(page, "Q3 Business Review", report(assetId), REPORT_SETTINGS);
  await page.goto(`/documents/${id}`);
  await expect(page.locator(".ProseMirror > .doc-page-gap").first()).toBeVisible();
  const editorPages = await settledPages(page);

  await page.getByRole("button", { name: "Export PDF" }).click();
  const dialog = page.getByRole("dialog", { name: "Export PDF" });
  // Polled with isVisible: in Firefox over WebDriver BiDi, a waiting toBeVisible() sometimes misses the change.
  await expect.poll(() => dialog.getByText(new RegExp(`The exact PDF · ${editorPages} pages`)).isVisible(), { timeout: 60_000 }).toBe(true);
  let bytes: Buffer;
  if (!firefoxOverBidi()) {
    const downloadPromise = page.waitForEvent("download");
    await dialog.getByRole("button", { name: "Download PDF" }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe("q3-business-review.pdf");
    bytes = readFileSync((await download.path())!);
  } else {
    // Firefox over WebDriver BiDi: Playwright gets no download events, and clicking inside a page that shows a PDF in
    // Firefox's own viewer (a frame of its own) hangs. So the file the button saves is fetched directly, and the
    // dialog is closed with the keyboard, as a user can.
    const fileUrl = await page.evaluate(() => document.querySelector("dialog[open] object")!.getAttribute("data")!.replace(/\?inline=1.*$/, ""));
    const response = await page.request.get(fileUrl);
    expect(response.headers()["content-disposition"]).toBe('attachment; filename="q3-business-review.pdf"');
    bytes = await response.body();
    await page.keyboard.press("Escape");
    await expect.poll(() => page.evaluate(() => Boolean(document.querySelector("dialog[open]")))).toBe(false);
  }
  expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
  // The link is clickable and the headings are bookmarks (the outline).
  expect(bytes.toString("latin1")).toMatch(/\/URI\s*\(https:\/\/example\.com\/finance\)/);
  expect(bytes.toString("latin1")).toContain("/Outlines");
});
