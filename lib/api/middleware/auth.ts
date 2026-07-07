import { timingSafeEqual } from "crypto";
import type { NextRequest } from "next/server";
import { getAuthService } from "@/lib/services";
import { getSessionTokenFromRequest, getCsrfTokenFromRequestHeader } from "@/lib/auth/cookies";
import { logAuditEvent } from "@/lib/auth/audit-log";
import { AUDIT_EVENT } from "@/constants/auth";
import { roleMeetsMinimum, type UserRole } from "@/constants/roles";
import { ApiError } from "@/lib/errors";

export interface AuthContext {
  adminUserId: string;
  role: UserRole;
  sessionId: string;
}

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

function timingSafeStringEqual(a: string, b: string): boolean {
  const bufferA = Buffer.from(a);
  const bufferB = Buffer.from(b);
  if (bufferA.length !== bufferB.length) return false;
  return timingSafeEqual(bufferA, bufferB);
}

/**
 * Real authentication + authorization middleware, replacing Milestone 1's fail-closed
 * placeholder.
 *
 * 1. Reads the session cookie and validates it via `AuthService` (hash lookup, expiry,
 *    revocation, idle timeout, account-still-active — see auth.service.ts).
 * 2. For any state-changing request (anything but GET/HEAD/OPTIONS), also validates the
 *    `X-CSRF-Token` header against the session's stored token (double-submit-cookie pattern —
 *    the token travels to the client via a separate, non-HttpOnly cookie set at login).
 * 3. If `minimumRole` is given, checks the admin's role against it via the same role hierarchy
 *    already used elsewhere (`roleMeetsMinimum`) — unchanged from Milestone 1, so every
 *    existing call site (the Event routes) keeps working exactly as written.
 *
 * Throws `ApiError.unauthorized()` (401) for a missing/invalid session, or
 * `ApiError.forbidden()` (403) for a valid session with insufficient role/CSRF — and logs a
 * `permission_denied` audit event for the latter.
 */
export async function requireAuth(request: NextRequest, minimumRole?: UserRole): Promise<AuthContext> {
  const rawToken = getSessionTokenFromRequest(request);
  if (!rawToken) {
    throw ApiError.unauthorized("Authentication required");
  }

  const validated = await getAuthService().validateSession(rawToken);
  if (!validated) {
    throw ApiError.unauthorized("Session is invalid or has expired");
  }

  const { session, admin } = validated;

  if (!SAFE_METHODS.has(request.method)) {
    const csrfHeader = getCsrfTokenFromRequestHeader(request);
    if (!csrfHeader || !timingSafeStringEqual(csrfHeader, session.csrfToken)) {
      logAuditEvent(AUDIT_EVENT.PERMISSION_DENIED, {
        adminUserId: admin.id,
        sessionId: session.id,
        reason: "csrf_token_mismatch",
      });
      throw ApiError.forbidden("Invalid or missing CSRF token");
    }
  }

  if (minimumRole && !roleMeetsMinimum(admin.role, minimumRole)) {
    logAuditEvent(AUDIT_EVENT.PERMISSION_DENIED, {
      adminUserId: admin.id,
      sessionId: session.id,
      reason: `role_${admin.role}_below_${minimumRole}`,
    });
    throw ApiError.forbidden("You do not have permission to perform this action");
  }

  return { adminUserId: admin.id, role: admin.role, sessionId: session.id };
}
