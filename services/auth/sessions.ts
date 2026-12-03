import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import type { PublicUser } from "@/features/auth/utils/credentials";
import type { Database } from "@/services/db/client";
import { sessions, users } from "@/services/db/schema";

/*
 * Cookie sessions. The cookie holds a random 32-byte token; the database stores only its SHA-256
 * hash (sessions_token_hash_format), so a database leak can't be used to sign in.
 *
 * "Keep me signed in" → a 7-day cookie and session. Otherwise a browser-session cookie (gone when
 * the browser closes) whose server session also ends after 24 hours at the latest.
 */

export const SESSION_COOKIE = "session";
const DAY_MS = 24 * 60 * 60 * 1000;
export const REMEMBERED_SESSION_MS = 7 * DAY_MS;
export const BROWSER_SESSION_MS = DAY_MS;

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(
  db: Database,
  userId: string,
  remember: boolean,
  now: Date = new Date(),
): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + (remember ? REMEMBERED_SESSION_MS : BROWSER_SESSION_MS));
  await db.insert(sessions).values({ userId, tokenHash: hashToken(token), expiresAt, createdAt: now });
  return { token, expiresAt };
}

/** The user a session token belongs to, or null when the token is unknown or expired. */
export async function findSessionUser(db: Database, token: string): Promise<PublicUser | null> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const [row] = await db
    .select({ id: users.id, name: users.name, email: users.email })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, new Date())))
    .limit(1);
  return row ?? null;
}

export async function deleteSession(db: Database, token: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
}

// ---------------------------------------------------------------------------
// Cookie header helpers (framework-independent, so route handlers stay testable)
// ---------------------------------------------------------------------------

/** Reads the session token from a request's Cookie header. */
export function sessionTokenFrom(request: Request): string | null {
  const header = request.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const [name, ...value] = part.trim().split("=");
    if (name === SESSION_COOKIE) return decodeURIComponent(value.join("="));
  }
  return null;
}

/**
 * The Set-Cookie value for a new session. `Secure` only in production: browsers (Safari) reject
 * Secure cookies on plain-http localhost, where this app runs during development.
 */
export function sessionCookie(token: string, expiresAt: Date | null): string {
  const parts = [`${SESSION_COOKIE}=${token}`, "Path=/", "HttpOnly", "SameSite=Lax"];
  if (expiresAt) parts.push(`Max-Age=${Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / 1000))}`);
  if (process.env.NODE_ENV === "production") parts.push("Secure");
  return parts.join("; ");
}

export function clearedSessionCookie(): string {
  const parts = [`${SESSION_COOKIE}=`, "Path=/", "HttpOnly", "SameSite=Lax", "Max-Age=0"];
  if (process.env.NODE_ENV === "production") parts.push("Secure");
  return parts.join("; ");
}
