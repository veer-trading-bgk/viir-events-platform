import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "crypto";
import { promisify } from "util";

const scrypt = promisify(scryptCallback) as (
  password: string,
  salt: Buffer,
  keylen: number
) => Promise<Buffer>;

/**
 * Password hashing via Node's built-in `crypto.scrypt` — a memory-hard KDF the OWASP Password
 * Storage Cheat Sheet lists as an accepted alternative to bcrypt/argon2id. Chosen specifically
 * to avoid adding a native-binding dependency (`bcrypt`) that can fail to install on some
 * platforms/CI images, while still requiring zero new packages — `crypto` is a Node built-in.
 *
 * Stored format: `scrypt$<saltHex>$<hashHex>`, self-describing so the KDF could be swapped for
 * a stronger one later without invalidating already-hashed passwords (verify would just branch
 * on the scheme prefix).
 */

const SALT_LENGTH = 16;
const KEY_LENGTH = 64;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_LENGTH);
  const derivedKey = await scrypt(password, salt, KEY_LENGTH);
  return `scrypt$${salt.toString("hex")}$${derivedKey.toString("hex")}`;
}

/** Timing-safe: always runs the full scrypt computation and always uses
 *  `crypto.timingSafeEqual` for the final comparison, so neither a malformed stored hash nor a
 *  wrong password returns measurably faster than a correct one. */
export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;

  const [, saltHex, hashHex] = parts;
  const salt = Buffer.from(saltHex, "hex");
  const expected = Buffer.from(hashHex, "hex");

  const derivedKey = await scrypt(password, salt, expected.length);
  if (derivedKey.length !== expected.length) return false;

  return timingSafeEqual(derivedKey, expected);
}

/**
 * A precomputed, throwaway hash to verify against when the submitted email doesn't match any
 * account — so a login attempt against a nonexistent account takes the same time as one
 * against a real account with a wrong password, closing a user-enumeration-via-timing gap.
 * Generated once per process from random bytes, never a fixed literal.
 */
let cachedDummyHash: Promise<string> | null = null;

export function getDummyHash(): Promise<string> {
  if (!cachedDummyHash) {
    cachedDummyHash = hashPassword(randomBytes(32).toString("hex"));
  }
  return cachedDummyHash;
}
