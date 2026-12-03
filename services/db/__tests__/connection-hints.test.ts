import { randomUUID } from "node:crypto";
import { describe, expect, test } from "vitest";
import { shortDatabaseHint } from "../connection-hints.mjs";

const URL_5432 = "postgres://app@localhost:5432/ai_ppt_builder";

/** Drizzle wraps the driver error: `Failed query: …` with the PostgreSQL error as its cause. */
function wrapped(code: string, message: string) {
  return new Error("Failed query: select …", { cause: Object.assign(new Error(message), { code }) });
}

describe("shortDatabaseHint", () => {
  test("names each setup problem with its fix", () => {
    expect(shortDatabaseHint(Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNREFUSED" }), URL_5432)).toBe(
      "Nothing is listening on localhost:5432. Start the database with npm run db:up, or fix the port in DATABASE_URL in .env.local.",
    );
    expect(shortDatabaseHint(wrapped("28000", 'role "app" does not exist'), URL_5432)).toContain(
      "localhost:5432 answered, but it is not this project's database",
    );
    expect(shortDatabaseHint(wrapped("42P01", 'relation "users" does not exist'), URL_5432)).toBe(
      'The database has no tables yet (relation "users" does not exist). Run: npm run db:migrate',
    );
    expect(shortDatabaseHint(new Error("✖ DATABASE_URL is not set."), undefined)).toContain("DATABASE_URL is not set");
  });

  test("never includes the password from the URL", () => {
    const secret = randomUUID();
    const url = new URL("postgres://app@localhost:5433/x");
    url.password = secret;
    const hint = shortDatabaseHint(wrapped("28P01", "password authentication failed"), url.href);
    expect(hint).not.toContain(secret);
  });
});
