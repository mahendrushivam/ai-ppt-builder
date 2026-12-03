import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { canStoreKeys, decryptApiKey, encryptApiKey, lastFour } from "../secrets";

const SECRET = "test-secret-that-is-long-enough-0123456789";
const KEY = "gsk_live_1234567890abcdefWXYZ";
const ALICE = { userId: "11111111-1111-4111-8111-111111111111", provider: "groq" as const };

beforeEach(() => vi.stubEnv("AI_KEYS_SECRET", SECRET));
afterEach(() => vi.unstubAllEnvs());

describe("API key encryption", () => {
  test("round-trips, and the stored value doesn't contain the key", () => {
    const stored = encryptApiKey(KEY, ALICE);

    expect(stored).toMatch(/^v1:[A-Za-z0-9+/]+={0,2}$/);
    expect(stored).not.toContain(KEY);
    expect(stored).not.toContain("WXYZ");
    expect(decryptApiKey(stored, ALICE)).toBe(KEY);
  });

  test("encrypts the same key differently every time", () => {
    expect(encryptApiKey(KEY, ALICE)).not.toBe(encryptApiKey(KEY, ALICE));
  });

  test("is bound to the user and the provider: a copied row doesn't decrypt for anyone else", () => {
    const stored = encryptApiKey(KEY, ALICE);

    expect(decryptApiKey(stored, { ...ALICE, userId: "22222222-2222-4222-8222-222222222222" })).toBeNull();
    expect(decryptApiKey(stored, { ...ALICE, provider: "gemini" })).toBeNull();
  });

  test("rejects tampered data and a different server secret", () => {
    const stored = encryptApiKey(KEY, ALICE);
    const bytes = Buffer.from(stored.slice(3), "base64");
    bytes[bytes.length - 1] ^= 1;

    expect(decryptApiKey(`v1:${bytes.toString("base64")}`, ALICE)).toBeNull();
    vi.stubEnv("AI_KEYS_SECRET", "another-secret-that-is-long-enough-9876543210");
    expect(decryptApiKey(stored, ALICE)).toBeNull();
  });

  test("can't save keys without a long enough server secret", () => {
    vi.stubEnv("AI_KEYS_SECRET", "short");

    expect(canStoreKeys()).toBe(false);
    expect(() => encryptApiKey(KEY, ALICE)).toThrow("AI_KEYS_SECRET");
  });

  test("shows only the last 4 characters", () => {
    expect(lastFour(KEY)).toBe("WXYZ");
  });
});
