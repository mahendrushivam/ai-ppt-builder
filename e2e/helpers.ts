import type { JSONContent } from "@tiptap/core";
import { expect, type Page } from "@playwright/test";

/** Signs up a fresh user in this page's browser context (the session cookie is set for the page). */
export async function signUp(page: Page): Promise<void> {
  const email = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  const response = await page.request.post("/api/auth/sign-up", { data: { name: "Priya Sharma", email, password: "correct horse battery" }, headers: { origin: origin() } });
  expect(response.status()).toBe(201);
}

const origin = () => process.env.E2E_BASE_URL ?? "http://localhost:3000";

/** Creates a document through the API (faster than typing), returning its id. */
export async function createDocument(page: Page, title: string, content: JSONContent, settings: Record<string, unknown> = {}): Promise<string> {
  const id = `doc_${Array.from({ length: 12 }, () => "abcdefghijklmnopqrstuvwxyz0123456789"[Math.floor(Math.random() * 36)]).join("")}`;
  const now = new Date().toISOString();
  const document = { id, title, settings, content, createdAt: now, updatedAt: now };
  expect((await page.request.post("/api/documents", { data: { document }, headers: { origin: origin() } })).status()).toBe(201);
  expect((await page.request.put(`/api/documents/${id}`, { data: { document, baseVersion: 0 }, headers: { origin: origin() } })).status()).toBe(200);
  return id;
}

/**
 * Pastes `html` the way a user does: a real copy (the page's copy event puts exactly this HTML on the clipboard, as
 * Word does) and a real Ctrl/Cmd+V into the focused editor. A synthetic paste event isn't enough: Firefox empties its
 * clipboard data.
 */
export async function pasteHtml(page: Page, html: string): Promise<void> {
  await page.evaluate((value) => {
    window.addEventListener(
      "copy",
      (event) => {
        event.clipboardData!.setData("text/html", value);
        event.clipboardData!.setData("text/plain", value.replace(/<[^>]*>/g, " "));
        event.preventDefault();
        event.stopImmediatePropagation();
      },
      { capture: true, once: true },
    );
  }, html);
  await page.keyboard.press("ControlOrMeta+C");
  await page.keyboard.press("ControlOrMeta+V");
}

export async function uploadImage(page: Page, png: Buffer): Promise<string> {
  const response = await page.request.post("/api/assets", { multipart: { file: { name: "photo.png", mimeType: "image/png", buffer: png } }, headers: { origin: origin() } });
  expect(response.status()).toBe(201);
  return ((await response.json()) as { assetId: string }).assetId;
}

export { paragraph, REPORT_SETTINGS, report, text } from "./fixtures";
