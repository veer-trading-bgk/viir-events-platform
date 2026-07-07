import type { NextRequest } from "next/server";
import { getAuthService } from "@/lib/services";
import { successResponse, parseJsonBody, logRequest, handleApiError, getClientIp } from "@/lib/api";
import { setAuthCookies } from "@/lib/auth/cookies";
import { adminLoginSchema } from "@/lib/validation";

/**
 * POST /api/auth/login — the only unauthenticated admin endpoint. Rate-limited by IP and by
 * account (see AuthService.login); returns a generic "Invalid email or password" for every
 * failure mode except an active account-lockout, by design (see AuthService for why that one
 * case is more specific).
 */
export async function POST(request: NextRequest) {
  logRequest(request);
  try {
    const { email, password } = await parseJsonBody(request, adminLoginSchema);
    const ipAddress = getClientIp(request);
    const userAgent = request.headers.get("user-agent");

    const result = await getAuthService().login(email, password, { ipAddress, userAgent });

    const response = successResponse({
      admin: result.admin,
      sessionId: result.session.id,
      expiresAt: result.session.expiresAt,
    });

    setAuthCookies(response, {
      sessionToken: result.sessionToken,
      csrfToken: result.session.csrfToken,
      expiresAt: new Date(result.session.expiresAt),
    });

    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
