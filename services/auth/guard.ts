import "server-only";
import type { PublicUser } from "@/features/auth/utils/credentials";
import { getDb, unavailableMessage } from "@/services/db/client";
import { findSessionUser, sessionTokenFrom } from "./sessions";

export type AuthResult = { ok: true; user: PublicUser } | { ok: false; response: Response };

/** Error body for API responses; the same shape the AI client already reads (`error.message`, `error.retryable`). */
export function errorResponse(status: number, code: string, message: string, extra: Record<string, unknown> = {}): Response {
  return Response.json({ error: { code, message, retryable: status >= 500, ...extra } }, { status });
}

export const SESSION_ENDED_MESSAGE = "Your session has ended. Sign in again to continue.";

/**
 * The first line of every protected API route: the signed-in user, or the response to send back
 * (401 without a valid session, 403 for a cross-site request, 503 when sessions can't be checked).
 */
export async function requireUser(request: Request): Promise<AuthResult> {
  if (!isSameOrigin(request)) {
    return { ok: false, response: errorResponse(403, "cross_site", "This request came from another site and was rejected.") };
  }
  const token = sessionTokenFrom(request);
  if (!token) return { ok: false, response: errorResponse(401, "unauthenticated", SESSION_ENDED_MESSAGE) };
  try {
    const user = await findSessionUser(getDb(), token);
    return user
      ? { ok: true, user }
      : { ok: false, response: errorResponse(401, "unauthenticated", SESSION_ENDED_MESSAGE) };
  } catch (error) {
    console.error("Checking the session failed:", error);
    return {
      ok: false,
      response: errorResponse(503, "unavailable", unavailableMessage("Sign-in is unavailable right now. Try again in a moment.", error)),
    };
  }
}

/**
 * Browsers send `Origin` with every POST. A mutating request from another site is rejected, on top
 * of the SameSite=Lax cookie. Requests without `Origin` (curl, server-to-server) aren't browser
 * cross-site requests, and they still need a valid session cookie.
 */
export function isSameOrigin(request: Request): boolean {
  if (request.method === "GET" || request.method === "HEAD") return true;
  const origin = request.headers.get("origin");
  if (origin === null) return true;
  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    return false;
  }
  const hosts = [request.headers.get("x-forwarded-host"), request.headers.get("host"), new URL(request.url).host];
  return hosts.some((host) => host !== null && host === originHost);
}
