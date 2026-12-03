import { defineConfig, devices } from "@playwright/test";

// E2E_BROWSERS=chromium,firefox,webkit runs the editor tests in all three (after `npx playwright install`). Chromium
// only by default: it is the one the PDF worker uses, and the only one in some CI images.
const BROWSERS = (process.env.E2E_BROWSERS ?? "chromium").split(",").map((name) => name.trim()).filter(Boolean);
const FIREFOX_PATH = process.env.E2E_FIREFOX_PATH?.trim() || undefined;
const DEVICE: Record<string, string> = { chromium: "Desktop Chrome", firefox: "Desktop Firefox", webkit: "Desktop Safari" };

/**
 * End-to-end tests (Phase 3, M7): `npm run test:e2e` against a running app with its database, e.g.
 *   npm run build && PDF_WORKER=inline npm start        (then, in another terminal)
 *   E2E_BASE_URL=http://localhost:3000 npm run test:e2e
 * PDF_CHROMIUM_PATH picks the browser (any Chromium 131+), as for the PDF worker; without it, Playwright's own.
 * Every test signs up a fresh user, so runs don't depend on each other or on existing data.
 */
export default defineConfig({
  testDir: "e2e",
  testIgnore: ["**/webdriver/**"], // WebDriver flows (Safari, WebKitGTK): npm run test:e2e:webdriver
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    trace: "retain-on-failure",
  },
  projects: BROWSERS.map((name) => ({
    name,
    use: {
      ...devices[DEVICE[name] ?? "Desktop Chrome"],
      viewport: { width: 1440, height: 900 },
      // Firefox: Playwright's own build, or with E2E_FIREFOX_PATH any installed Firefox 143+ (driven over WebDriver BiDi).
      ...(name === "firefox" && FIREFOX_PATH ? { channel: "moz-firefox" } : {}),
      launchOptions: { executablePath: name === "chromium" ? process.env.PDF_CHROMIUM_PATH?.trim() || undefined : name === "firefox" ? FIREFOX_PATH : undefined },
    },
  })),
});
