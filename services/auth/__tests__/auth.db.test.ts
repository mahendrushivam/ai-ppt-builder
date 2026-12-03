import { eq } from "drizzle-orm";
import { describe, expect, inject, test, vi } from "vitest";
import { setupTestDb } from "@/testing/db/test-db";
import { sessions, users } from "@/services/db/schema";
import { requireUser } from "../guard";
import { signIn, signOut, signUp } from "../routes";
import { createSession, hashToken } from "../sessions";
import { PRIYA_EMAIL, testEmail } from "@/testing/emails";

const db = setupTestDb();
const ORIGIN = "http://localhost:3000";

function post(path: string, body: unknown, cookie?: string): Request {
  return new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", origin: ORIGIN, ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  });
}

/** "session=abc; Path=/; …" → "session=abc" */
function cookieFrom(response: Response): string {
  return (response.headers.get("set-cookie") ?? "").split(";")[0];
}

const PRIYA = { name: "Priya Sharma", email: `  ${testEmail("Priya", "Acme.io")} `, password: "correct horse battery", remember: true };

describe("sign-up", () => {
  test("creates the account, signs the user in and remembers them for 7 days", async () => {
    const response = await signUp(post("/api/auth/sign-up", PRIYA));

    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ user: { name: "Priya Sharma", email: PRIYA_EMAIL } });
    const setCookie = response.headers.get("set-cookie") ?? "";
    expect(setCookie).toMatch(/^session=[\w-]{43}; Path=\/; HttpOnly; SameSite=Lax; Max-Age=60479\d$/);

    const [row] = await db.select().from(users);
    expect(row.email).toBe(PRIYA_EMAIL);
    expect(row.passwordHash).not.toContain("correct horse battery");
  });

  test("without 'keep me signed in' sets a browser-session cookie (no Max-Age)", async () => {
    const response = await signUp(post("/api/auth/sign-up", { ...PRIYA, remember: false }));

    expect(response.headers.get("set-cookie")).not.toContain("Max-Age");
  });

  test("refuses a second account for the same email, whatever its case", async () => {
    await signUp(post("/api/auth/sign-up", PRIYA));
    const response = await signUp(post("/api/auth/sign-up", { ...PRIYA, email: testEmail("PRIYA") }));

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "email_taken", field: "email" } });
    expect(await db.$count(users)).toBe(1);
  });

  test("explains a weak password next to the password field", async () => {
    const response = await signUp(post("/api/auth/sign-up", { ...PRIYA, password: "short" }));

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ error: { field: "password", message: expect.stringContaining("at least 10 characters") } });
  });
});

describe("sign-in", () => {
  test("with the right password starts a session stored only as a hash", async () => {
    await signUp(post("/api/auth/sign-up", PRIYA));
    await db.delete(sessions);

    const response = await signIn(post("/api/auth/sign-in", { email: PRIYA_EMAIL, password: PRIYA.password, remember: true }));

    expect(response.status).toBe(200);
    const token = cookieFrom(response).replace("session=", "");
    const [stored] = await db.select().from(sessions);
    expect(stored.tokenHash).toBe(hashToken(token));
    expect(stored.tokenHash).not.toBe(token);
  });

  test("gives the same answer for a wrong password and an unknown email", async () => {
    await signUp(post("/api/auth/sign-up", PRIYA));

    const wrongPassword = await signIn(post("/api/auth/sign-in", { email: PRIYA_EMAIL, password: "not the password" }));
    const unknownEmail = await signIn(post("/api/auth/sign-in", { email: testEmail("nobody"), password: "not the password" }));

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(await wrongPassword.json()).toEqual(await unknownEmail.json());
    expect(wrongPassword.headers.get("set-cookie")).toBeNull();
  });
});

describe("sessions", () => {
  test("let the user through protected routes until they sign out", async () => {
    const cookie = cookieFrom(await signUp(post("/api/auth/sign-up", PRIYA)));

    const before = await requireUser(post("/api/ai/chat", {}, cookie));
    expect(before).toMatchObject({ ok: true, user: { email: PRIYA_EMAIL } });

    const signedOut = await signOut(post("/api/auth/sign-out", {}, cookie));
    expect(signedOut.status).toBe(204);
    expect(signedOut.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(await db.$count(sessions)).toBe(0);

    const after = await requireUser(post("/api/ai/chat", {}, cookie));
    expect(after.ok).toBe(false);
    expect(!after.ok && after.response.status).toBe(401);
  });

  test("stop working once they expire", async () => {
    await signUp(post("/api/auth/sign-up", PRIYA));
    const [user] = await db.select().from(users).where(eq(users.email, PRIYA_EMAIL));
    const eightDaysAgo = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
    const { token } = await createSession(db, user.id, true, eightDaysAgo);

    const result = await requireUser(post("/api/ai/chat", {}, `session=${token}`));

    expect(!result.ok && result.response.status).toBe(401);
  });

  test("reject a made-up token without a database lookup", async () => {
    const result = await requireUser(post("/api/ai/chat", {}, "session=not-a-real-token"));
    expect(!result.ok && result.response.status).toBe(401);
  });
});

describe("when the database can't be used", () => {
  const WRONG_PORT = "postgres://app@localhost:5499/ai_ppt_builder";
  const signInRequest = () => post("/api/auth/sign-in", { email: PRIYA_EMAIL, password: PRIYA.password });

  test("development says why and how to fix it; production keeps the public message", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubEnv("DATABASE_URL", WRONG_PORT);

    const dev = await signIn(signInRequest());
    expect(dev.status).toBe(503);
    expect((await dev.json()).error.message).toBe(
      "Sign-in is unavailable right now. Try again in a moment. [Development: Nothing is listening on localhost:5499. " +
        "Start the database with npm run db:up, or fix the port in DATABASE_URL in .env.local.]",
    );

    vi.stubEnv("NODE_ENV", "production");
    const prod = await signIn(signInRequest());
    expect((await prod.json()).error.message).toBe("Sign-in is unavailable right now. Try again in a moment.");
  });

  test("fixing DATABASE_URL works without restarting the server", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    await signUp(post("/api/auth/sign-up", PRIYA));

    vi.stubEnv("DATABASE_URL", WRONG_PORT);
    expect((await signIn(signInRequest())).status).toBe(503);

    vi.stubEnv("DATABASE_URL", inject("testDatabaseUrl")); // the user fixes .env.local
    expect((await signIn(signInRequest())).status).toBe(200);
  });
});
