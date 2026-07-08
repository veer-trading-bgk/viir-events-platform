import type { NextRequest } from "next/server";
import { getAuthService } from "@/lib/services";
import { successResponse, parseJsonBody, logRequest, handleApiError, getClientIp } from "@/lib/api";
import { setAuthCookies } from "@/lib/auth/cookies";
import { adminLoginSchema } from "@/lib/validation";
import { isAppError } from "@/lib/errors";

/** Recursively expands an Error (and any `.cause` chain) into a plain, JSON-serializable object
 *  — Error's own properties (message, stack) are non-enumerable, so JSON.stringify(error) alone
 *  would otherwise log "{}" and lose everything. */
function serializeError(value: unknown): unknown {
  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      stack: value.stack,
      ...(value.cause !== undefined ? { cause: serializeError(value.cause) } : {}),
    };
  }
  return value;
}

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
    // AppError (invalid credentials, lockout, validation, etc.) is an expected, already-classified
    // failure with its own status code — not the unhandled path that falls through to a 500 below.
    if (!isAppError(error)) {
      console.error(
        "Unhandled exception in POST /api/auth/login:",
        JSON.stringify(serializeError(error))
      );
    }
    return handleApiError(error);
  }
}
