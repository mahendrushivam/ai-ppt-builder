import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/*
 * Print tokens (D39): how the PDF worker's browser opens one user's print page without a session. HMAC-SHA256 over
 * the user, the document and an expiry; valid 2 minutes; only for that document (and the images it uses).
 * PDF_PRINT_TOKEN_SECRET (32+ characters) is shared by the web server and the worker. In development with the worker
 * inside the web server (PDF_WORKER=inline) a random per-process secret is used if none is set.
 */
export type PrintClaims = { userId: string; documentId: string; expires: number };
export const PRINT_TOKEN_TTL_MS = 2 * 60 * 1000;

const globalForToken = globalThis as typeof globalThis & { __printSecret?: Buffer };

function secret(): Buffer {
  const configured = process.env.PDF_PRINT_TOKEN_SECRET?.trim();
  if (configured) {
    if (configured.length < 32) throw new Error("PDF_PRINT_TOKEN_SECRET must be at least 32 characters.");
    return Buffer.from(configured);
  }
  if (process.env.NODE_ENV === "production" && process.env.PDF_WORKER?.trim().toLowerCase() === "external") {
    throw new Error("Set PDF_PRINT_TOKEN_SECRET (32+ characters) on the web server and the PDF worker.");
  }
  globalForToken.__printSecret ??= randomBytes(32);
  return globalForToken.__printSecret;
}

const sign = (payload: string) => createHmac("sha256", secret()).update(payload).digest("base64url");

export function createPrintToken(claims: Omit<PrintClaims, "expires">, now = Date.now()): string {
  const payload = Buffer.from(JSON.stringify({ ...claims, expires: now + PRINT_TOKEN_TTL_MS })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function verifyPrintToken(token: string | undefined | null, now = Date.now()): PrintClaims | null {
  if (!token || token.length > 1000) return null;
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined) return null;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString()) as PrintClaims;
    if (typeof claims.userId !== "string" || typeof claims.documentId !== "string" || typeof claims.expires !== "number") return null;
    return claims.expires > now ? claims : null;
  } catch {
    return null;
  }
}
