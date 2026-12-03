import "server-only";
import { z } from "zod";
import { signInRequestSchema, signUpRequestSchema } from "@/features/auth/utils/credentials";
import { getDb, unavailableMessage } from "@/services/db/client";
import { deleteExpiredRowsAtMostHourly } from "@/services/db/retention";
import { errorResponse, isSameOrigin } from "./guard";
import { clearedSessionCookie, createSession, deleteSession, sessionCookie, sessionTokenFrom } from "./sessions";
import { authenticate, createUser } from "./users";

/*
 * The sign-up, sign-in and sign-out handlers (`app/api/auth/*` re-export them). They read and set
 * the cookie on the Request/Response directly, so they run unchanged in tests.
 */

const UNAVAILABLE = "Sign-in is unavailable right now. Try again in a moment.";

async function readBody<S extends z.ZodType>(request: Request, schema: S): Promise<{ ok: true; data: z.output<S> } | { ok: false; response: Response }> {
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return { ok: false, response: errorResponse(400, "invalid_request", "The request body must be JSON.") };
  }
  const parsed = schema.safeParse(json);
  if (parsed.success) return { ok: true, data: parsed.data };
  // The first problem, with the field it belongs to, so the form can show it next to that field.
  const [issue] = parsed.error.issues;
  return { ok: false, response: errorResponse(400, "invalid_request", issue.message, { field: issue.path[0] ?? null }) };
}

export async function signUp(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) return errorResponse(403, "cross_site", "This request came from another site and was rejected.");
  const body = await readBody(request, signUpRequestSchema);
  if (!body.ok) return body.response;

  try {
    const db = getDb();
    const created = await createUser(db, body.data);
    if (!created.ok) {
      return errorResponse(409, "email_taken", "An account with this email already exists. Sign in instead.", { field: "email" });
    }
    const session = await createSession(db, created.user.id, body.data.remember);
    const response = Response.json({ user: created.user }, { status: 201 });
    response.headers.append("Set-Cookie", sessionCookie(session.token, body.data.remember ? session.expiresAt : null));
    return response;
  } catch (error) {
    console.error("Sign-up failed:", error);
    return errorResponse(503, "unavailable", unavailableMessage(UNAVAILABLE, error));
  }
}

export async function signIn(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) return errorResponse(403, "cross_site", "This request came from another site and was rejected.");
  const body = await readBody(request, signInRequestSchema);
  if (!body.ok) return body.response;

  try {
    const db = getDb();
    // Sessions are part of the data cleanup; sign-in is a natural moment to run it (at most hourly).
    void deleteExpiredRowsAtMostHourly(db);
    const user = await authenticate(db, body.data);
    if (!user) {
      // One message for both "no such email" and "wrong password", so it doesn't reveal who has an account.
      return errorResponse(401, "invalid_credentials", "That email and password don't match. Check them and try again.");
    }
    const session = await createSession(db, user.id, body.data.remember);
    const response = Response.json({ user });
    response.headers.append("Set-Cookie", sessionCookie(session.token, body.data.remember ? session.expiresAt : null));
    return response;
  } catch (error) {
    console.error("Sign-in failed:", error);
    return errorResponse(503, "unavailable", unavailableMessage(UNAVAILABLE, error));
  }
}

/** Ends the session on the server and clears the cookie. Safe to call when already signed out. */
export async function signOut(request: Request): Promise<Response> {
  if (!isSameOrigin(request)) return errorResponse(403, "cross_site", "This request came from another site and was rejected.");
  const token = sessionTokenFrom(request);
  if (token) {
    try {
      await deleteSession(getDb(), token);
    } catch (error) {
      // The cookie is cleared anyway; the stale session expires on its own.
      console.error("Deleting the session failed:", error);
    }
  }
  const response = new Response(null, { status: 204 });
  response.headers.append("Set-Cookie", clearedSessionCookie());
  return response;
}
