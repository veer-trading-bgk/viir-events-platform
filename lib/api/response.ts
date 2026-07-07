import { NextResponse } from "next/server";
import { HTTP_STATUS } from "@/constants/api";
import { applySecurityHeaders } from "./security-headers";
import type { ApiResponse, PaginationMeta, CursorMeta } from "@/types/common";

/**
 * Envelope formatters matching the contract in API_SPEC.md's Conventions section:
 * `{ data, error }` on success, with an optional `meta` for paginated results — `CursorMeta`
 * for DynamoDB-query-backed lists, `PaginationMeta` otherwise (see types/common.ts).
 *
 * Every response built here also gets `applySecurityHeaders` (Final Milestone hardening pass —
 * previously only the login route called it explicitly, so every other one of the ~30 API
 * routes shipped without `X-Content-Type-Options`/`X-Frame-Options`/`Cache-Control: no-store`.
 * Applying it at the envelope layer instead of per-route means it's now impossible for a new
 * route to forget it).
 */

export function successResponse<T>(
  data: T,
  init?: { status?: number; meta?: PaginationMeta | CursorMeta }
): NextResponse<ApiResponse<T>> {
  const body: ApiResponse<T> = { data, error: null };
  if (init?.meta) {
    body.meta = init.meta;
  }
  return applySecurityHeaders(NextResponse.json(body, { status: init?.status ?? HTTP_STATUS.OK }));
}

export function errorResponse(
  code: string,
  message: string,
  status: number = HTTP_STATUS.INTERNAL_SERVER_ERROR
): NextResponse<ApiResponse<null>> {
  return applySecurityHeaders(NextResponse.json({ data: null, error: { code, message } }, { status }));
}
