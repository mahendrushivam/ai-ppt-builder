import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Builder, By, type Capabilities, Key, type WebDriver } from "selenium-webdriver";
import { Select } from "selenium-webdriver/lib/select";
import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { gradientPng } from "@/testing/images";
import { REPORT_SETTINGS, report } from "../fixtures";

/*
 * The Phase 3 flows over W3C WebDriver, for browsers Playwright can't drive (M7, cross-browser run):
 *   Safari on macOS:  safaridriver --enable (once), then  safaridriver -p 4444
 *                     WEBDRIVER_BROWSER=safari E2E_BASE_URL=http://localhost:3000 npm run test:e2e:webdriver
 *   WebKitGTK (Linux, the Safari engine):  WebKitWebDriver --port=4444
 *                     WEBDRIVER_BROWSER=webkitgtk WEBKITGTK_BROWSER=/path/to/MiniBrowser npm run test:e2e:webdriver
 * Same flows as e2e/documents.spec.ts and the axe scan of e2e/a11y.spec.ts, with a real keyboard, real copy and
 * paste, and a real file chooser. WebDriver can't see downloads, so the PDF is fetched from the link the dialog offers.
 */
const BASE = (process.env.E2E_BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const SERVER = process.env.WEBDRIVER_URL ?? "http://localhost:4444";
const BROWSER = process.env.WEBDRIVER_BROWSER ?? "safari";
// The production build sets Secure session cookies, which WebKit refuses over plain-http localhost: test it over
// HTTPS (a local proxy with a self-signed certificate: WEBDRIVER_ACCEPT_INSECURE_CERTS=1), or test `npm run dev`.
const ACCEPT_INSECURE = process.env.WEBDRIVER_ACCEPT_INSECURE_CERTS === "1";

function capabilities(): Record<string, unknown> {
  if (BROWSER === "webkitgtk") {
    return { browserName: "MiniBrowser", acceptInsecureCerts: ACCEPT_INSECURE, "webkitgtk:browserOptions": { binary: process.env.WEBKITGTK_BROWSER ?? "MiniBrowser", args: ["--automation", ...(ACCEPT_INSECURE ? ["--ignore-tls-errors"] : [])] } };
  }
  return { browserName: BROWSER, ...(ACCEPT_INSECURE ? { acceptInsecureCerts: true } : {}) };
}

let driver: WebDriver;
let MOD: string = Key.CONTROL;

beforeAll(async () => {
  driver = await new Builder().usingServer(SERVER).withCapabilities(capabilities() as unknown as Capabilities).build();
  await driver.manage().window().setRect({ width: 1440, height: 900 }).catch(() => undefined);
  await driver.manage().setTimeouts({ script: 60_000 });
  await driver.get(`${BASE}/sign-in`);
  const mac = await driver.executeScript<boolean>("return /Mac/.test(navigator.platform)");
  MOD = mac ? Key.META : Key.CONTROL;
}, 120_000);

afterAll(async () => {
  await driver?.quit();
});

beforeEach(async () => {
  // A fresh user per test: sign out (a new cookie) by signing up again.
  await driver.get(`${BASE}/sign-in`);
  const email = `wd-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  const status = await api("POST", "/api/auth/sign-up", { name: "Priya Sharma", email, password: "correct horse battery" });
  expect(status.status).toBe(201);
}, 60_000);

// ── helpers ──────────────────────────────────────────────────────────────────────────────────────

/** fetch() from the page, so the session cookie and the same-origin check apply as for the app itself. */
async function api(method: string, path: string, body?: unknown): Promise<{ status: number; json: unknown }> {
  return driver.executeAsyncScript<{ status: number; json: unknown }>(
    `const [method, path, body, done] = arguments;
     fetch(path, { method, headers: body === null ? {} : { "Content-Type": "application/json" }, body: body === null ? undefined : JSON.stringify(body) })
       .then(async (response) => done({ status: response.status, json: await response.json().catch(() => null) }), (error) => done({ status: 0, json: String(error) }));`,
    method,
    path,
    body ?? null,
  );
}

async function waitFor<T>(what: string, check: () => Promise<T | null | undefined | false>, timeoutMs = 20_000): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  let last: unknown = null;
  while (Date.now() < deadline) {
    try {
      const value = await check();
      if (value) return value;
    } catch (error) {
      last = error;
    }
    await driver.sleep(250);
  }
  throw new Error(`Timed out waiting for ${what}${last ? ` (${String(last)})` : ""}`);
}

const css = (selector: string) => driver.findElements(By.css(selector));
/** Counted in the page: the page gaps are redrawn while pages settle, so element handles to them can go stale. */
const count = (selector: string) => driver.executeScript<number>("return document.querySelectorAll(arguments[0]).length", selector);
const one = (selector: string) => waitFor(selector, async () => (await css(selector))[0]);
const textOf = async (selector: string) => (await one(selector)).getText();
/** Clicks a button, finding it again if the page re-rendered it in between. */
const click = (name: string) =>
  waitFor(`click "${name}"`, async () => {
    await (await button(name)).click();
    return true;
  });
const button = (name: string) => waitFor(`button "${name}"`, async () => {
  for (const element of await driver.findElements(By.css("button"))) {
    const label = (await element.getAttribute("aria-label")) || (await element.getText());
    if (label.trim() === name && (await element.isDisplayed())) return element;
  }
  return null;
});
/** The control a <label> names, inside `scope`. */
const labelled = (scope: string, label: string) =>
  waitFor(`"${label}"`, async () => {
    for (const element of await css(`${scope} label`)) {
      if ((await element.getText()).trim() !== label) continue;
      const id = await element.getAttribute("for");
      if (id) return (await css(`[id="${id}"]`))[0];
    }
    return null;
  });
const bodyText = () => driver.executeScript<string>("return document.body.innerText");
const waitForText = (text: string | RegExp, timeoutMs?: number) =>
  waitFor(`text ${text}`, async () => {
    const body = await bodyText();
    return typeof text === "string" ? body.includes(text) : text.test(body);
  }, timeoutMs);
const saved = () => waitFor("Saved", async () => (await driver.findElements(By.xpath("//*[@role='status' and normalize-space()='Saved']"))).length > 0);

async function keys(...sequence: string[]) {
  await driver.actions({ async: true }).sendKeys(...sequence).perform();
}
async function chord(modifier: string, key: string) {
  await driver.actions({ async: true }).keyDown(modifier).sendKeys(key).keyUp(modifier).perform();
}

async function newDocument() {
  await driver.get(`${BASE}/documents`);
  await click("New document");
  await waitFor("the editor", async () => /\/documents\/doc_/.test(await driver.getCurrentUrl()));
  const editor = await one(".ProseMirror");
  await editor.click();
  return editor;
}

async function createDocument(title: string, content: unknown, settings: Record<string, unknown> = {}): Promise<string> {
  const id = `doc_${Array.from({ length: 12 }, () => "abcdefghijklmnopqrstuvwxyz0123456789"[Math.floor(Math.random() * 36)]).join("")}`;
  const now = new Date().toISOString();
  const document = { id, title, settings, content, createdAt: now, updatedAt: now };
  expect((await api("POST", "/api/documents", { document })).status).toBe(201);
  expect((await api("PUT", `/api/documents/${id}`, { document, baseVersion: 0 })).status).toBe(200);
  return id;
}

async function uploadImage(): Promise<string> {
  const png = gradientPng(600, 360).toString("base64");
  return driver.executeAsyncScript<string>(
    `const [png, done] = arguments;
     const bytes = Uint8Array.from(atob(png), (c) => c.charCodeAt(0));
     const form = new FormData();
     form.set("file", new File([bytes], "photo.png", { type: "image/png" }));
     fetch("/api/assets", { method: "POST", body: form }).then((r) => r.json()).then((body) => done(body.assetId), (e) => done(String(e)));`,
    png,
  );
}

/** Page count once the page gaps stop moving (fonts, images and charts load after the text). */
async function settledPages(): Promise<number> {
  await waitFor("page gaps", async () => (await count(".ProseMirror > .doc-page-gap")) > 0);
  let previous = -1;
  for (;;) {
    const gaps = await count(".ProseMirror > .doc-page-gap");
    if (gaps === previous) return gaps + 1;
    previous = gaps;
    await driver.sleep(750);
  }
}

/** axe-core, injected from node_modules: serious and critical WCAG 2.1 A/AA violations. */
const AXE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
async function axe(name: string): Promise<string[]> {
  await driver.executeScript(AXE);
  const violations = await driver.executeAsyncScript<{ id: string; impact: string; nodes: { target: string[] }[] }[]>(
    `const done = arguments[0];
     axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } }).then((r) => done(r.violations), (e) => done([{ id: String(e), impact: "critical", nodes: [] }]));`,
  );
  return violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${name}: ${v.id} (${v.nodes.length}) ${v.nodes[0]?.target.join(" ") ?? ""}`);
}

// ── the flows ────────────────────────────────────────────────────────────────────────────────────

describe(`Phase 3 documents in ${BROWSER} (WebDriver)`, () => {
  test("write and style a new document; it autosaves, reopens identical and shows in the list", async () => {
    await driver.get(`${BASE}/documents`);
    await waitForText("No documents yet");
    await newDocument();
    await new Select(await one("select[aria-label='Paragraph style']")).selectByValue("title");
    await keys("Quarterly report", Key.ENTER);
    await new Select(await one("select[aria-label='Paragraph style']")).selectByValue("h1");
    await keys("Summary", Key.ENTER, "Revenue grew ");
    await chord(MOD, "b");
    await keys("12%");
    await chord(MOD, "b");
    await keys(Key.ENTER);
    await click("Bulleted list");
    await keys("First point");
    await saved();

    await driver.navigate().refresh();
    await waitFor("the title", async () => (await textOf(".ProseMirror p[data-variant=title]")) === "Quarterly report");
    expect(await textOf(".ProseMirror h1")).toBe("Summary");
    expect(await textOf(".ProseMirror strong")).toBe("12%");
    expect(await textOf(".ProseMirror ul li")).toBe("First point");
    const title = await waitFor("the title field", async () => (await driver.findElements(By.xpath("//label[span[normalize-space()='Document title']]//input")))[0]);
    expect(await title.getAttribute("value")).toBe("Quarterly report");

    await driver.get(`${BASE}/documents`);
    await waitFor("the card", async () => (await driver.findElements(By.xpath("//h3[normalize-space()='Quarterly report']"))).length > 0);
  }, 120_000);

  test("paste from Word (real copy and paste) keeps the structure and says what it left out", async () => {
    await newDocument();
    const html = readFileSync("features/documents/editor/__tests__/fixtures/word-clipboard.html", "utf8");
    // The page's copy event puts exactly Word's HTML on the clipboard; then a real paste.
    await driver.executeScript(
      `const value = arguments[0];
       window.addEventListener("copy", (event) => { event.clipboardData.setData("text/html", value); event.clipboardData.setData("text/plain", "Word"); event.preventDefault(); event.stopImmediatePropagation(); }, { capture: true, once: true });`,
      html,
    );
    await chord(MOD, "c");
    await chord(MOD, "v");
    await waitForText("Pasted from Word.");
    await waitForText(/Not kept: footnote/);
    expect(await textOf(".ProseMirror ul ul li")).toBe("Re-assessed every year");
    expect((await css(".ProseMirror ol li")).length).toBe(2);
    expect((await css(".ProseMirror td[colspan='2']")).length).toBe(1);
    await saved();
  }, 120_000);

  test("tables, images (real file chooser) and charts", async () => {
    await newDocument();
    await click("Insert table");
    await click("+ Row below");
    const cells = await css(".ProseMirror td");
    // Select two cells by dragging across them, as with a mouse.
    await driver.actions({ async: true }).move({ origin: cells[0] }).press().move({ origin: cells[1], duration: 300 }).release().perform();
    await click("Merge cells");
    await waitFor("a merged cell", async () => (await css(".ProseMirror td[colspan='2']")).length === 1);

    await chord(MOD, Key.END);
    await click("Insert image");
    const file = join(tmpdir(), `wd-photo-${Date.now()}.png`);
    writeFileSync(file, gradientPng(400, 250));
    const input = await one("dialog[open] input[type=file]");
    await input.sendKeys(file);
    await waitFor("the preview", async () => (await css("dialog[open] img")).length > 0);
    const alt = await one("dialog[open] #image-alt");
    await alt.click();
    await alt.sendKeys("A gradient test image");
    const insert = (await driver.findElements(By.xpath("//dialog[@open]//button[normalize-space()='Insert image']")))[0];
    await insert.click();
    await waitFor("the image", async () => (await (await one(".ProseMirror figure.doc-image img")).getAttribute("alt")) === "A gradient test image");

    await click("Insert chart");
    await new Select(await labelled("aside[aria-label='Chart']", "Chart type")).selectByValue("line");
    const caption = await one("aside[aria-label='Chart'] #chart-caption");
    await caption.click();
    await caption.sendKeys("Figure 1. Revenue by quarter.");
    await waitFor("a line chart", async () => (await css(".ProseMirror .recharts-line")).length === 1);
    await saved();

    await driver.navigate().refresh();
    await waitFor("the merged cell after reload", async () => (await css(".ProseMirror td[colspan='2']")).length === 1);
    const image = await one(".ProseMirror figure.doc-image img");
    await driver.executeScript("arguments[0].scrollIntoView({ block: 'center' })", image);
    await waitFor("the image loaded", async () => (await driver.executeScript<number>("return arguments[0].naturalWidth", image)) === 400);
    expect(await textOf(".ProseMirror .doc-chart figcaption")).toBe("Figure 1. Revenue by quarter.");
  }, 180_000);

  test("page gaps like Word, and the 25-page limit pauses saving without losing anything", async () => {
    const assetId = await uploadImage();
    const id = await createDocument("Q3 Business Review", report(assetId), REPORT_SETTINGS);
    await driver.get(`${BASE}/documents/${id}`);
    const pages = await settledPages();
    expect(pages).toBeGreaterThanOrEqual(3);
    const firstGap = await driver.executeScript<string>("return document.querySelector('.ProseMirror > .doc-page-gap').textContent");
    expect(firstGap).toContain(`Page 1 of ${pages}`);
    expect(firstGap).toContain("Q3 2026");
    // Zoom only scales the drawing: the same pages at every zoom, and clicks still land where they point.
    for (const zoom of ["75", "150"]) {
      await new Select(await one("footer[aria-label='Document status'] select")).selectByValue(zoom);
      await driver.sleep(800);
      expect(await count(".ProseMirror > .doc-page-gap")).toBe(pages - 1);
    }
    await (await one(".ProseMirror h1")).click();
    await keys(Key.END, "!");
    await waitFor("the typed character", async () => (await textOf(".ProseMirror h1")) === "1. Regional performance!");
    await keys(Key.BACK_SPACE);
    await new Select(await one("footer[aria-label='Document status'] select")).selectByValue("100");

    await (await one(".ProseMirror")).click();
    await chord(MOD, Key.END);
    for (let index = 0; index < 26; index++) await chord(MOD, Key.ENTER);
    await waitForText(/Documents can have up to 25/);
    await waitForText("Not saved: over 25 pages");
    for (let index = 0; index < 26; index++) await chord(MOD, "z");
    await saved();
    await waitFor("the original pages", async () => (await count(".ProseMirror > .doc-page-gap")) === pages - 1);
  }, 180_000);

  test("Export PDF: the exact PDF (same pages as the editor) from the worker, and its file", async () => {
    const assetId = await uploadImage();
    const id = await createDocument("Q3 Business Review", report(assetId), REPORT_SETTINGS);
    await driver.get(`${BASE}/documents/${id}`);
    const pages = await settledPages();
    await click("Export PDF");
    await waitForText(new RegExp(`The exact PDF · ${pages} pages`), 60_000);
    const file = await driver.executeAsyncScript<{ status: number; disposition: string; head: string; size: number; text: string }>(
      `const done = arguments[0];
       const url = document.querySelector("dialog[open] object").getAttribute("data").replace(/\\?inline=1.*$/, "");
       fetch(url).then(async (r) => { const bytes = new Uint8Array(await r.arrayBuffer()); let text = ""; for (const b of bytes) text += String.fromCharCode(b);
         done({ status: r.status, disposition: r.headers.get("content-disposition"), head: text.slice(0, 5), size: bytes.length, text: (text.match(/\\/URI\\s*\\([^)]*\\)/) || [""])[0] + (text.includes("/Outlines") ? " /Outlines" : "") }); });`,
    );
    expect(file.status).toBe(200);
    expect(file.disposition).toBe('attachment; filename="q3-business-review.pdf"');
    expect(file.head).toBe("%PDF-");
    expect(file.text).toBe("/URI (https://example.com/finance) /Outlines");
    // Download PDF is enabled; Print… opens the print page.
    expect(await (await button("Download PDF")).isEnabled()).toBe(true);
    await keys(Key.ESCAPE);
    await waitFor("the dialog closed", async () => (await css("dialog[open]")).length === 0);
  }, 180_000);

  test("existing screens (Phases 1–2): create an account through the form, a blank presentation, every screen in the sidebar", async () => {
    // Signed out first: the form itself is under test here.
    await driver.manage().deleteAllCookies();
    await driver.get(`${BASE}/sign-in`);
    await waitFor("the Create account tab", async () => {
      const tab = (await driver.findElements(By.xpath("//*[@role='tab' and normalize-space()='Create account']")))[0];
      if (!tab) return null;
      await tab.click();
      return (await tab.getAttribute("aria-selected")) === "true";
    });
    await (await labelled("form", "Name")).sendKeys("Priya Sharma");
    await (await labelled("form", "Email")).sendKeys(`wd-smoke-${Date.now()}@example.com`);
    await (await labelled("form", "Password")).sendKeys("correct horse battery");
    const submit = await waitFor("the submit button", async () => (await driver.findElements(By.xpath("//form//button[@type='submit']")))[0]);
    await submit.click();
    await waitFor("the home page", async () => (await textOf("h1")).includes("Priya"));

    await click("+ Blank presentation");
    await waitFor("the deck editor", async () => /\/decks\//.test(await driver.getCurrentUrl()));
    await waitFor("Add slide", async () => (await driver.findElements(By.xpath("//button[contains(normalize-space(), 'Add slide')]"))).length > 0);
    await waitFor("Saved", async () => (await bodyText()).includes("Saved"));

    for (const [path, heading] of [["/presentations", "All presentations"], ["/documents", "Documents"], ["/evals", "Model evaluation"], ["/settings/ai", "AI providers and models"]]) {
      await driver.get(`${BASE}${path}`);
      await waitFor(heading, async () => (await textOf("h1")) === heading);
    }
    await driver.get(`${BASE}/presentations`);
    await waitForText("Untitled presentation");
  }, 180_000);

  test("accessibility: no serious or critical axe violations on the Phase 3 screens", async () => {
    const assetId = await uploadImage();
    const id = await createDocument("Q3 Business Review", report(assetId), REPORT_SETTINGS);
    const problems: string[] = [];
    await driver.get(`${BASE}/documents`);
    await waitFor("the card", async () => (await driver.findElements(By.xpath("//h3[normalize-space()='Q3 Business Review']"))).length > 0);
    problems.push(...(await axe("documents list")));
    await driver.get(`${BASE}/documents/${id}`);
    await settledPages();
    problems.push(...(await axe("editor")));
    await click("Page setup");
    problems.push(...(await axe("page setup")));
    await click("Close page setup");
    await (await one(".ProseMirror .doc-chart")).click();
    await one("aside[aria-label='Chart']");
    problems.push(...(await axe("chart panel")));
    await click("Insert image");
    problems.push(...(await axe("image dialog")));
    await (await driver.findElements(By.xpath("//dialog[@open]//button[normalize-space()='Cancel']")))[0].click();
    await click("Export PDF");
    await waitForText(/The exact PDF/, 60_000);
    problems.push(...(await axe("export dialog")));
    expect(problems).toEqual([]);
  }, 240_000);
});
