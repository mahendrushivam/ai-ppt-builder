import { existsSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { chromium } from "playwright-core";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { closePdfBrowser, renderPdf } from "../render";

/*
 * Plan §9, checked in M7: the worker's Chromium can only reach the app. Two local servers stand in for "the app" and
 * "anywhere else" (another origin); the page tries every way of reaching the other one. Needs a Chromium
 * (PDF_CHROMIUM_PATH or `npx playwright install chromium`); skipped without one.
 */
const chromiumPath = process.env.PDF_CHROMIUM_PATH?.trim() || chromium.executablePath();
const haveChromium = Boolean(chromiumPath && existsSync(chromiumPath));

let app: Server;
let elsewhere: Server;
const elsewhereHits: string[] = [];
const listen = (server: Server) => new Promise<string>((resolve) => server.listen(0, "127.0.0.1", () => resolve(`http://127.0.0.1:${(server.address() as AddressInfo).port}`)));

describe.skipIf(!haveChromium)("PDF renderer", () => {
  let otherOrigin = "";
  let appOrigin = "";
  beforeAll(async () => {
    elsewhere = createServer((request, response) => (elsewhereHits.push(request.url ?? ""), response.end("x")));
    otherOrigin = (await listen(elsewhere)).replace("127.0.0.1", "localhost"); // same machine, different origin
    app = createServer((request, response) => {
      response.setHeader("content-type", "text/html");
      // A print page that never becomes ready (a chart that never draws, a font that never loads).
      if (request.url === "/stuck") return response.end("<!doctype html><p>Loading…</p>");
      response.end(`<!doctype html><html><head><link rel="stylesheet" href="${otherOrigin}/css"></head><body>
        <h1>Report</h1><img src="${otherOrigin}/img"><iframe src="${otherOrigin}/frame"></iframe>
        <script>
          fetch("${otherOrigin}/fetch").catch(() => {});
          navigator.sendBeacon?.("${otherOrigin}/beacon", "x");
          setTimeout(() => { window.__printPages = 1; window.__printReady = true; }, 300);
        </script></body></html>`);
    });
    appOrigin = await listen(app);
  });
  afterAll(async () => {
    await closePdfBrowser();
    app?.close();
    elsewhere?.close();
  });

  test("prints the app's page and blocks every request to anywhere else", async () => {
    const rendered = await renderPdf(`${appOrigin}/print`, { timeoutMs: 15_000, bookmarks: true });
    expect(rendered.pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(rendered.pages).toBe(1);
    expect(elsewhereHits).toEqual([]);
    expect(rendered.blocked.map((url) => new URL(url).pathname).sort()).toEqual(expect.arrayContaining(["/css", "/fetch", "/frame", "/img"]));
  }, 30_000);

  test("stops a print page that never becomes ready at the time limit (D41)", async () => {
    const started = Date.now();
    await expect(renderPdf(`${appOrigin}/stuck`, { timeoutMs: 1500, bookmarks: false })).rejects.toThrow(/timeout/i);
    expect(Date.now() - started).toBeLessThan(10_000);
  }, 30_000);
});
