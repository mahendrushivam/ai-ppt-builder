import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import type { ProviderId } from "./config";

/*
 * Encryption of users' own API keys (Phase 2, M3b) with AES-256-GCM. The key comes from the server secret
 * AI_KEYS_SECRET (at least 32 characters, e.g. `openssl rand -base64 32`). Each ciphertext is bound to its user and
 * provider as additional authenticated data, so a row copied to another user, or to another provider, doesn't
 * decrypt. Stored as "v1:" + base64(iv ‖ auth tag ‖ ciphertext). Plain keys are never logged.
 */

const VERSION = "v1:";
const IV_BYTES = 12;
const TAG_BYTES = 16;
const MIN_SECRET_LENGTH = 32;

/** A key as users paste it: printable characters without spaces. */
export const API_KEY_PATTERN = /^[\x21-\x7E]{8,512}$/;

type Owner = { userId: string; provider: ProviderId };

function secretKey(): Buffer | null {
  const secret = process.env.AI_KEYS_SECRET?.trim() ?? "";
  if (secret.length < MIN_SECRET_LENGTH) return null;
  return createHash("sha256").update(secret).digest();
}

/** Whether users can save keys here: only when the server has AI_KEYS_SECRET. */
export function canStoreKeys(): boolean {
  return secretKey() !== null;
}

function additionalData({ userId, provider }: Owner): Buffer {
  return Buffer.from(`user-ai-key:v1:${userId}:${provider}`, "utf8");
}

export function encryptApiKey(apiKey: string, owner: Owner): string {
  const key = secretKey();
  if (!key) throw new Error(`AI_KEYS_SECRET must be set (at least ${MIN_SECRET_LENGTH} characters) to save API keys.`);
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(additionalData(owner));
  const ciphertext = Buffer.concat([cipher.update(apiKey, "utf8"), cipher.final()]);
  return VERSION + Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString("base64");
}

/** The plain key, or null when it can't be read (no secret, another secret, tampered, or another owner's row). */
export function decryptApiKey(stored: string, owner: Owner): string | null {
  const key = secretKey();
  if (!key || !stored.startsWith(VERSION)) return null;
  try {
    const bytes = Buffer.from(stored.slice(VERSION.length), "base64");
    if (bytes.length <= IV_BYTES + TAG_BYTES) return null;
    const decipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, IV_BYTES));
    decipher.setAAD(additionalData(owner));
    decipher.setAuthTag(bytes.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
    return Buffer.concat([decipher.update(bytes.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

/** What the settings page shows of a saved key. */
export function lastFour(apiKey: string): string {
  return apiKey.slice(-4);
}
