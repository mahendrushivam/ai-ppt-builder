import "server-only";
import { type Browser, chromium } from "playwright-core";

/*
 * The PDF renderer (D32 as revised in M0): one Chromium per worker process, a fresh context per export, the app's
 * print route opened with a print token, and EVERY request outside the app's origin aborted, so a document can never
 * make the worker fetch anything else (M0 F11). Waits for the print page's ready flag (fonts, charts, images,
 * pagination), then prints with bookmarks and a tagged structure.
 */
export type RenderedPdf = { pdf: Buffer; pages: number; blocked: string[] };

const globalForBrowser = globalThis as typeof globalThis & { __pdfBrowser?: Promise<Browser> };

async function browser(): Promise<Browser> {
  const existing = globalForBrowser.__pdfBrowser;
  if (existing) {
    const current = await existing.catch(() => null);
    if (current?.isConnected()) return current;
  }
  // PDF_CHROMIUM_PATH: any Chromium 131+ (page margin boxes); otherwise the one `npx playwright install chromium` put.
  const launching = chromium.launch({ executablePath: process.env.PDF_CHROMIUM_PATH?.trim() || undefined, args: ["--disable-dev-shm-usage", "--font-render-hinting=none"] });
  globalForBrowser.__pdfBrowser = launching;
  return launching;
}

export async function closePdfBrowser(): Promise<void> {
  const current = await globalForBrowser.__pdfBrowser?.catch(() => null);
  globalForBrowser.__pdfBrowser = undefined;
  await current?.close().catch(() => undefined);
}

export async function renderPdf(printUrl: string, options: { timeoutMs: number; bookmarks: boolean }): Promise<RenderedPdf> {
  const origin = new URL(printUrl).origin;
  const context = await (await browser()).newContext({ serviceWorkers: "block", acceptDownloads: false });
  const blocked: string[] = [];
  try {
    await context.route("**/*", (route) => {
      const target = route.request().url();
      if (target.startsWith(`${origin}/`) || target.startsWith("data:") || target.startsWith("blob:")) return route.continue();
      blocked.push(target);
      return route.abort("blockedbyclient");
    });
    const page = await context.newPage();
    page.setDefaultTimeout(options.timeoutMs);
    const response = await page.goto(printUrl, { waitUntil: "load", timeout: options.timeoutMs });
    if (!response?.ok()) throw new Error(`The print page answered ${response?.status() ?? "nothing"}.`);
    await page.waitForFunction(() => (window as { __printReady?: boolean }).__printReady === true, undefined, { timeout: options.timeoutMs });
    const pages = await page.evaluate(() => (window as { __printPages?: number }).__printPages ?? 0);
    const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true, outline: options.bookmarks, tagged: true });
    return { pdf, pages, blocked };
  } finally {
    await context.close().catch(() => undefined);
  }
}
