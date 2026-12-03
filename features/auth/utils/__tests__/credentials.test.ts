import { describe, expect, test } from "vitest";
import { emailSchema, passwordRules, safeNextPath, signUpRequestSchema } from "../credentials";
import { PRIYA_EMAIL, testEmail } from "@/testing/emails";

describe("safeNextPath", () => {
  test("keeps paths inside this app", () => {
    expect(safeNextPath("/decks/deck_abcdefabcdef")).toBe("/decks/deck_abcdefabcdef");
    expect(safeNextPath("/decks/x/print?slide=2")).toBe("/decks/x/print?slide=2");
  });

  test("never sends users to another site or back to sign-in", () => {
    for (const next of ["https://evil.example", "//evil.example", "/\\evil.example", "evil.example", "", null, undefined, "/sign-in?next=/"]) {
      expect(safeNextPath(next)).toBe("/");
    }
  });
});

describe("credentials", () => {
  test("emails are trimmed and lower-cased, like the database requires", () => {
    expect(emailSchema.parse(`  ${testEmail("Priya", "Acme.IO")} `)).toBe(PRIYA_EMAIL);
    expect(emailSchema.safeParse("priya@").success).toBe(false);
  });

  test("new passwords need 10 characters and can't be a common password", () => {
    expect(passwordRules("correct horse battery").every((rule) => rule.met)).toBe(true);
    expect(passwordRules("Password123").find((rule) => rule.label.startsWith("Not"))?.met).toBe(false);
    expect(signUpRequestSchema.safeParse({ name: "P", email: testEmail("p", "a.io"), password: "short" }).success).toBe(false);
  });
});
