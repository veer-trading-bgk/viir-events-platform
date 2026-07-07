import type { NextRequest } from "next/server";
import { getAuthService } from "@/lib/services";
import { successResponse, logRequest, handleApiError } from "@/lib/api";
import { getSessionTokenFromRequest, clearAuthCookies } from "@/lib/auth/cookies";

/** POST /api/auth/logout — revokes the current session and clears both auth cookies.
 *  Idempotent: calling it with no session (or an already-revoked one) still returns 200. */
export async function POST(request: NextRequest) {
  logRequest(request);
  try {
    const rawToken = getSessionTokenFromRequest(request);
    if (rawToken) {
      // Best-effort: we don't already know the adminUserId without a full validate, and
      // logging out is safe to attempt even for an already-invalid token.
      await getAuthService().logout(rawToken);
    }

    const response = successResponse({ loggedOut: true });
    clearAuthCookies(response);
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
