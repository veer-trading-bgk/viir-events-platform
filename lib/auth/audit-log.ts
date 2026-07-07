import { logger } from "@/lib/logger";
import { AUDIT_EVENT, type AuditEventType } from "@/constants/auth";

/**
 * Every field here is deliberately safe to log: admin/session identifiers, IP, and a reason
 * code — never a password, password hash, raw session token, or CSRF token. Callers (mainly
 * AuthService) never have those sensitive values in scope by the time they'd call this anyway.
 */
export interface AuditContext {
  adminUserId?: string;
  email?: string;
  ipAddress?: string | null;
  sessionId?: string;
  reason?: string;
  targetAdminUserId?: string;
  action?: string;
  /** `logger.info`/`logger.warn` take a `Record<string, unknown>` — this index signature is
   *  what makes this specific interface structurally assignable to that, not just duck-typed. */
  [key: string]: unknown;
}

const WARN_EVENTS = new Set<AuditEventType>([AUDIT_EVENT.LOGIN_FAILURE, AUDIT_EVENT.PERMISSION_DENIED]);

export function logAuditEvent(event: AuditEventType, context: AuditContext = {}): void {
  const message = `audit_${event}`;
  if (WARN_EVENTS.has(event)) {
    logger.warn(message, context);
  } else {
    logger.info(message, context);
  }
}
