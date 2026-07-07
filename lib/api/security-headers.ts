import type { NextResponse } from "next/server";

/**
 * Applied to every API JSON response via `lib/api/response.ts`'s `successResponse`/
 * `errorResponse` (and the two raw-`NextResponse` file-download routes that call this directly —
 * CSV export, `.ics` calendar). Not a global `middleware.ts`, so it never touches the rendered
 * HTML of the public landing page — that has its own CSP/frame-ancestors concerns (see
 * `docs/DEPLOYMENT.md`'s Security Headers section), which is a page-level, not API-level, policy.
 *
 * Until the Final Milestone hardening pass, only the login route called this explicitly, so
 * every other API response shipped without these headers — see `lib/api/response.ts`'s docstring.
 */
export function applySecurityHeaders<T extends NextResponse>(response: T): T {
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("Cache-Control", "no-store");
  return response;
}
