import type { NextRequest } from "next/server";
import { requireAuth, type AuthContext } from "./auth";
import { hasPermission, type Permission } from "@/lib/auth/permissions";
import { logAuditEvent } from "@/lib/auth/audit-log";
import { AUDIT_EVENT } from "@/constants/auth";
import { ApiError } from "@/lib/errors";

/**
 * Named-permission alternative to `requireAuth`'s minimum-role check — see
 * lib/auth/permissions.ts for why both exist. Still authenticates the session first (same
 * session/CSRF validation as `requireAuth`), then checks a specific `Permission` instead of a
 * role-hierarchy cutoff.
 */
export async function requirePermission(request: NextRequest, permission: Permission): Promise<AuthContext> {
  const auth = await requireAuth(request);

  if (!hasPermission(auth.role, permission)) {
    logAuditEvent(AUDIT_EVENT.PERMISSION_DENIED, {
      adminUserId: auth.adminUserId,
      sessionId: auth.sessionId,
      reason: `missing_permission_${permission}`,
    });
    throw ApiError.forbidden("You do not have permission to perform this action");
  }

  return auth;
}
