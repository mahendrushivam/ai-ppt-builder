import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * The Phase 3 flows over W3C WebDriver (Safari's safaridriver, WebKitGTK's WebKitWebDriver, geckodriver, …):
 * `npm run test:e2e:webdriver`, against a running app (E2E_BASE_URL) and a running driver (WEBDRIVER_URL).
 * See e2e/webdriver/documents.wd.test.ts. Kept out of `npm test`: it needs a browser, a driver and the app.
 */
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./", import.meta.url)) } },
  test: {
    environment: "node",
    include: ["e2e/webdriver/**/*.wd.test.ts"],
    fileParallelism: false,
    testTimeout: 180_000,
    hookTimeout: 120_000,
    reporters: ["verbose"],
  },
});
