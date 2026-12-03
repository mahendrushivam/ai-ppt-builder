import { afterEach, describe, expect, test, vi } from "vitest";
import { createPrintToken, PRINT_TOKEN_TTL_MS, verifyPrintToken } from "../token";
import { renderTimeoutMs } from "../worker";

afterEach(() => vi.unstubAllEnvs());

describe("print tokens (D39)", () => {
  test("a valid token names its user and document, and expires after 2 minutes", () => {
    vi.stubEnv("PDF_PRINT_TOKEN_SECRET", "x".repeat(40));
    const token = createPrintToken({ userId: "u1", documentId: "doc_aaaaaaaaaaaa" }, 1000);
    expect(verifyPrintToken(token, 2000)).toMatchObject({ userId: "u1", documentId: "doc_aaaaaaaaaaaa" });
    expect(verifyPrintToken(token, 1000 + PRINT_TOKEN_TTL_MS + 1)).toBeNull();
  });

  test("a changed payload, signature or secret is refused", () => {
    vi.stubEnv("PDF_PRINT_TOKEN_SECRET", "x".repeat(40));
    const token = createPrintToken({ userId: "u1", documentId: "doc_aaaaaaaaaaaa" });
    const [payload, signature] = token.split(".");
    const forged = Buffer.from(JSON.stringify({ userId: "u2", documentId: "doc_aaaaaaaaaaaa", expires: Date.now() + 60_000 })).toString("base64url");
    expect(verifyPrintToken(`${forged}.${signature}`)).toBeNull();
    expect(verifyPrintToken(`${payload}.${signature.slice(0, -2)}aa`)).toBeNull();
    expect(verifyPrintToken(`${payload}.${signature}.extra`)).toBeNull();
    expect(verifyPrintToken("")).toBeNull();
    vi.stubEnv("PDF_PRINT_TOKEN_SECRET", "y".repeat(40));
    expect(verifyPrintToken(token)).toBeNull();
  });

  test("a short secret is refused", () => {
    vi.stubEnv("PDF_PRINT_TOKEN_SECRET", "short");
    expect(() => createPrintToken({ userId: "u", documentId: "d" })).toThrow(/at least 32/);
  });

  test("D41: the render timeout grows with the pages, up to 90 s", () => {
    expect(renderTimeoutMs(1)).toBe(30_150);
    expect(renderTimeoutMs(25)).toBe(33_750);
    expect(renderTimeoutMs(1000)).toBe(90_000);
  });
});
