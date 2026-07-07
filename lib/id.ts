/**
 * ID generation.
 *
 * Uses the Web Crypto `randomUUID()` method via the global `crypto` object rather than
 * importing Node's `crypto` module directly. Both browsers and the Node/Edge runtimes Next.js
 * targets expose it as a global — and this utility needs to run in both: per API_SPEC.md,
 * the idempotency key on `POST /register` is generated client-side.
 */

function randomUUID(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  throw new Error("crypto.randomUUID() is not available in this runtime");
}

export function generateId(): string {
  return randomUUID();
}

/** Prefixed so idempotency keys are visually distinguishable from entity IDs in logs. */
export function generateIdempotencyKey(): string {
  return `idem_${randomUUID()}`;
}
