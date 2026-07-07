import type { NextRequest } from "next/server";

/** Shared by every route that needs the caller's IP (rate limiting, audit logging,
 *  registration attribution) — previously duplicated between the register and login routes. */
export function getClientIp(request: NextRequest): string | null {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) return forwardedFor.split(",")[0].trim();
  return request.headers.get("x-real-ip");
}
