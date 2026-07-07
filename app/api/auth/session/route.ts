import type { NextRequest } from "next/server";
import { getAuthService } from "@/lib/services";
import { successResponse, logRequest, handleApiError } from "@/lib/api";
import { getSessionTokenFromRequest } from "@/lib/auth/cookies";
import { ApiError } from "@/lib/errors";
import type { SessionSummary } from "@/types";

/** GET /api/auth/session — lightweight "am I logged in" check. Returns 401 with no session
 *  rather than a `{ authenticated: false }` 200 body, consistent with every other protected
 *  endpoint's error shape. */
export async function GET(request: NextRequest) {
  logRequest(request);
  try {
    const rawToken = getSessionTokenFromRequest(request);
    if (!rawToken) {
      throw ApiError.unauthorized("Not authenticated");
    }

    const validated = await getAuthService().validateSession(rawToken);
    if (!validated) {
      throw ApiError.unauthorized("Session is invalid or has expired");
    }

    const summary: SessionSummary = {
      sessionId: validated.session.id,
      adminUserId: validated.admin.id,
      role: validated.admin.role,
      expiresAt: validated.session.expiresAt,
    };

    return successResponse(summary);
  } catch (error) {
    return handleApiError(error);
  }
}
