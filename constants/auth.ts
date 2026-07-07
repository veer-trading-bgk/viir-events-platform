/**
 * Authentication/session configuration. Centralized here rather than scattered as magic
 * numbers through lib/auth/* and lib/services/auth.service.ts.
 */

export const SESSION_CONFIG = {
  /** Absolute session lifetime — a session is invalid after this regardless of activity. */
  ABSOLUTE_TTL_HOURS: 12,
  /** A session with no validated request in this long is treated as expired even if within
   *  the absolute TTL. */
  IDLE_TIMEOUT_MINUTES: 60,
  COOKIE_NAME: "admin_session",
  CSRF_COOKIE_NAME: "admin_csrf",
} as const;

export const LOGIN_RATE_LIMIT = {
  /** Network-level: attempts per IP, independent of which account is being targeted. */
  MAX_ATTEMPTS_PER_IP: 10,
  WINDOW_SECONDS: 15 * 60,
} as const;

/** Public registration, per IP (Final Milestone hardening — `POST /register` had no rate limit
 *  at all before this). Generous enough for a shared/office/carrier-grade-NAT IP registering
 *  several people for the same event, tight enough to block a script hammering the endpoint —
 *  see docs/RUNBOOK.md's "Analytics/registration abuse" section for how to tell the two apart. */
export const REGISTRATION_RATE_LIMIT = {
  MAX_ATTEMPTS_PER_IP: 20,
  WINDOW_SECONDS: 10 * 60,
} as const;

export const ACCOUNT_LOCKOUT = {
  /** Account-level: locks one specific account after this many failed attempts, regardless of
   *  source IP — protects against a distributed attack targeting a single admin. */
  MAX_FAILED_ATTEMPTS: 5,
  LOCKOUT_MINUTES: 15,
} as const;

export const AUDIT_EVENT = {
  LOGIN_SUCCESS: "login_success",
  LOGIN_FAILURE: "login_failure",
  LOGOUT: "logout",
  PERMISSION_DENIED: "permission_denied",
  PASSWORD_CHANGED: "password_changed",
  ADMIN_ACTION: "admin_action",
} as const;

export type AuditEventType = (typeof AUDIT_EVENT)[keyof typeof AUDIT_EVENT];
