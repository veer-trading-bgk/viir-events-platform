import { randomBytes, createHmac } from "crypto";
import { assertServerEnv, getServerEnv } from "@/config/env";

/**
 * The raw session token lives only in the client's cookie and is never persisted anywhere —
 * what's stored in DynamoDB (`Session.id`) is an HMAC of it, keyed by `SESSION_SECRET`. Using
 * an HMAC rather than a plain SHA-256 hash means that even if the DynamoDB table's contents
 * leaked, the stored values can't be used to derive or brute-force valid session tokens
 * without also having the server's secret — plain hashing of a high-entropy random token
 * wouldn't be crackable either, but a keyed hash costs nothing extra and removes any doubt.
 */

export function generateSessionToken(): string {
  return randomBytes(32).toString("hex"); // 256 bits of entropy
}

export function hashSessionToken(rawToken: string): string {
  assertServerEnv(["SESSION_SECRET"]);
  const { SESSION_SECRET } = getServerEnv();
  return createHmac("sha256", SESSION_SECRET as string).update(rawToken).digest("hex");
}

export function generateCsrfToken(): string {
  return randomBytes(24).toString("hex");
}
