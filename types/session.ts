import type { ID, ISODateString } from "./common";

/**
 * Added in Milestone 4 (Authentication & Admin Foundation). `id` is the SHA-256/HMAC hash of
 * the raw session token the client holds in its cookie — not a separately-issued identifier.
 * A hash is one-way (it doesn't let anyone reconstruct the usable token), so it's safe to
 * store, log, and return to the client as "which session is this" without being a secret
 * itself; only the raw token (never persisted anywhere) can actually authenticate a request.
 * See lib/auth/session-token.ts.
 */
export interface Session {
  id: ID;
  adminUserId: ID;
  /** Compared (timing-safe) against the `X-CSRF-Token` header on state-changing requests —
   *  see lib/api/middleware/auth.ts. Generated once at session creation. */
  csrfToken: string;
  createdAt: ISODateString;
  expiresAt: ISODateString;
  lastActivityAt: ISODateString;
  /** `null` while active; set the moment the session is logged out or force-revoked. A
   *  session is valid only when unrevoked, before `expiresAt`, and not idle past
   *  `SESSION_CONFIG.IDLE_TIMEOUT_MINUTES` since `lastActivityAt` — see AuthService. */
  revokedAt: ISODateString | null;
  userAgent: string | null;
  ipAddress: string | null;
}

/** What `POST /api/auth/login` and `GET /api/auth/session` return — deliberately excludes
 *  `csrfToken` from the JSON body (it travels via its own non-HttpOnly cookie instead, see
 *  lib/auth/cookies.ts) and excludes admin-user PII beyond what the caller already knows. */
export interface SessionSummary {
  sessionId: ID;
  adminUserId: ID;
  role: string;
  expiresAt: ISODateString;
}
