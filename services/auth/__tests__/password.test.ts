import { describe, expect, test } from "vitest";
import { hashPassword, verifyPassword } from "../password";

describe("password hashing", () => {
  test("verifies the right password and rejects a wrong one", async () => {
    const hash = await hashPassword("correct horse battery");

    expect(hash).toMatch(/^scrypt\$32768\$8\$3\$[\w-]{22}\$[\w-]{86}$/);
    expect(await verifyPassword("correct horse battery", hash)).toBe(true);
    expect(await verifyPassword("correct horse batterY", hash)).toBe(false);
  });

  test("salts every hash, so equal passwords don't produce equal hashes", async () => {
    expect(await hashPassword("same password!")).not.toBe(await hashPassword("same password!"));
  });

  test("never matches a malformed or tampered hash", async () => {
    const hash = await hashPassword("correct horse battery");
    const parts = hash.split("$");

    expect(await verifyPassword("correct horse battery", "plain-text")).toBe(false);
    expect(await verifyPassword("correct horse battery", ["scrypt", 2 ** 30, 8, 3, parts[4], parts[5]].join("$"))).toBe(false);
    expect(await verifyPassword("correct horse battery", ["scrypt", 1000, 8, 3, parts[4], parts[5]].join("$"))).toBe(false);
  });
});
