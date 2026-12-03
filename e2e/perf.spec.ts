import { mkdirSync, writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { createDocument, paragraph, signUp, text } from "./helpers";

/*
 * The M7 performance pass (not a pass/fail test): E2E_PERF=1 npm run test:e2e -- e2e/perf.spec.ts
 * For a short document and one at the 25-page limit with 50 charts: time until the editor is editable; per keystroke,
 * the time from keydown until the change is in the page and laid out (keyP*), and the editor's page measuring in the
 * next frame (measureP*, which includes the browser's layout); and the time to make the PDF. Writes
 * test-results/perf.json. Results in docs/phase-3/milestones/P3-M6-M7-completion.md.
 */
test("performance: short document and 25 pages with 50 charts", async ({ page }) => {
  test.skip(!process.env.E2E_PERF, "set E2E_PERF=1 to measure");
  test.setTimeout(240_000);
  await signUp(page);
  const chart = (n: number) => ({ type: "chart", attrs: { chartType: n % 3 === 0 ? "line" : n % 3 === 1 ? "bar" : "pie", categories: ["North", "South", "East", "West"], series: [{ name: "FY25", values: [42, 55, 31, 48] }], title: "", width: 50, align: "center", caption: `Figure ${n}.` } });
  const results: Record<string, unknown> = {};
  for (const [name, sections, charts] of [["short (2 pages, 2 charts)", 4, false], ["25 pages, 50 charts", 50, true]] as const) {
    const content = [];
    for (let n = 1; n <= sections; n++) {
      if (n % 2 === 1) content.push({ type: "heading", attrs: { level: 2 }, content: [text(`Section ${n}`)] });
      content.push(paragraph(text("Revenue grew 12% quarter on quarter to ₹53.3 crore, led by the West region after the pricing change in July. Gross margin held at 64%, and net revenue retention reached 118%. ".repeat(4))));
      if (charts || n <= 2) content.push(chart(n));
    }
    const id = await createDocument(page, "Perf", { type: "doc", content });
    const t0 = Date.now();
    await page.goto(`/documents/${id}`);
    await expect(page.getByRole("textbox", { name: "Document text" })).toBeVisible({ timeout: 60_000 });
    const editableMs = Date.now() - t0;
    await page.waitForTimeout(1500);
    const pages = (await page.locator(".ProseMirror > .doc-page-gap").count()) + 1;
    await page.getByRole("textbox", { name: "Document text" }).click();
    await page.keyboard.press("Control+Home");
    await page.keyboard.press("End");
    await page.evaluate(() => {
      const root = document.querySelector(".ProseMirror")!;
      const w = window as unknown as { __lat: number[]; __frame: number[]; __t0: number | null };
      w.__lat = [];
      w.__frame = [];
      w.__t0 = null;
      root.addEventListener("keydown", () => (w.__t0 = performance.now()), true);
      new MutationObserver(() => {
        if (w.__t0 === null) return;
        void (document.body as HTMLElement).offsetHeight; // the layout the change causes
        w.__lat.push(performance.now() - w.__t0);
        w.__t0 = null;
        // Runs after the editor's own measuring callback in the same frame: the time since the frame began is that work.
        requestAnimationFrame((frameStart) => w.__frame.push(performance.now() - frameStart));
      }).observe(root, { childList: true, subtree: true, characterData: true });
    });
    await page.keyboard.type(" The quick brown fox jumps over the lazy dog again and again.", { delay: 40 });
    await page.waitForTimeout(300);
    const lat = (await page.evaluate(() => (window as unknown as { __lat: number[] }).__lat)).sort((a, b) => a - b);
    const frame = (await page.evaluate(() => (window as unknown as { __frame: number[] }).__frame)).sort((a, b) => a - b);
    const q = (p: number, values = lat) => Math.round(values[Math.floor(p * (values.length - 1))] * 10) / 10;
    const t1 = Date.now();
    await page.getByRole("button", { name: "Export PDF" }).click();
    const dialog = page.getByRole("dialog", { name: "Export PDF" });
    await expect(dialog.getByText(/The exact PDF ·/)).toBeVisible({ timeout: 120_000 });
    results[name] = { editorPages: pages, editableMs, keys: lat.length, keyP50: q(0.5), keyP95: q(0.95), measureP50: q(0.5, frame), measureP95: q(0.95, frame), exportMs: Date.now() - t1, pdf: (await dialog.getByText(/The exact PDF ·/).textContent())?.trim() };
  }
  mkdirSync("test-results", { recursive: true });
  writeFileSync("test-results/perf.json", JSON.stringify(results, null, 1));
  console.table(results);
});
