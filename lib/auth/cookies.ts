import type { NextRequest, NextResponse } from "next/server";
import { SESSION_CONFIG } from "@/constants/auth";
import { getServerEnv } from "@/config/env";

/**
 * Cookie helpers operate explicitly on the `NextRequest`/`NextResponse` passed in, rather than
 * the ambient `cookies()` from `next/headers` — makes these unit-testable with a plain mock
 * object instead of Next's request-scoped context.
 */

function isProduction(): boolean {
  return getServerEnv().NODE_ENV === "production";
}

export function getSessionTokenFromRequest(request: NextRequest): string | null {
  return request.cookies.get(SESSION_CONFIG.COOKIE_NAME)?.value ?? null;
}

export function getCsrfTokenFromRequestHeader(request: NextRequest): string | null {
  return request.headers.get("x-csrf-token");
}

export function setAuthCookies(
  response: NextResponse,
  params: { sessionToken: string; csrfToken: string; expiresAt: Date }
): void {
  const secure = isProduction();
  response.cookies.set(SESSION_CONFIG.COOKIE_NAME, params.sessionToken, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    expires: params.expiresAt,
  });
  // Deliberately NOT httpOnly — the client must be able to read this to echo it back via the
  // `X-CSRF-Token` header on state-changing requests (double-submit pattern, verified against
  // the session's stored `csrfToken` server-side — see lib/api/middleware/auth.ts).
  response.cookies.set(SESSION_CONFIG.CSRF_COOKIE_NAME, params.csrfToken, {
    httpOnly: false,
    secure,
    sameSite: "lax",
    path: "/",
    expires: params.expiresAt,
  });
}

export function clearAuthCookies(response: NextResponse): void {
  const secure = isProduction();
  const expired = new Date(0);
  response.cookies.set(SESSION_CONFIG.COOKIE_NAME, "", { httpOnly: true, secure, sameSite: "lax", path: "/", expires: expired });
  response.cookies.set(SESSION_CONFIG.CSRF_COOKIE_NAME, "", { httpOnly: false, secure, sameSite: "lax", path: "/", expires: expired });
}
