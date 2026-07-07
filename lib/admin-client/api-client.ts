import type { ApiErrorShape, PaginationMeta, CursorMeta } from "@/types/common";

/**
 * The one place every admin dashboard screen talks to the backend — a thin `fetch` wrapper,
 * not a parallel data path. Every call here hits a real `/api/*` route (see
 * docs/API_SPEC.md); there is no mock data or client-side-only state standing in for it
 * anywhere in the dashboard.
 */

const SAFE_METHODS = new Set(["GET", "HEAD"]);

export class ApiClientError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(message: string, code: string, status: number) {
    super(message);
    this.name = "ApiClientError";
    this.code = code;
    this.status = status;
  }
}

export interface ApiResult<T> {
  data: T;
  meta?: PaginationMeta | CursorMeta;
}

/** Reads the CSRF token from the non-`HttpOnly` cookie the login response sets (see
 *  lib/auth/cookies.ts) and echoes it back on every mutating request — the double-submit
 *  pattern `requireAuth` checks server-side. */
function getCsrfToken(): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(/(?:^|;\s*)admin_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<ApiResult<T>> {
  const method = (init.method ?? "GET").toUpperCase();
  const headers = new Headers(init.headers);

  if (!SAFE_METHODS.has(method)) {
    const csrfToken = getCsrfToken();
    if (csrfToken) headers.set("X-CSRF-Token", csrfToken);
  }
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(path, { ...init, method, headers, credentials: "same-origin" });

  let body: { data: T | null; error: ApiErrorShape | null; meta?: PaginationMeta | CursorMeta } | null = null;
  try {
    body = await response.json();
  } catch {
    // No JSON body (e.g. a network-level failure) — fall through to the generic error below.
  }

  if (!response.ok || body?.error) {
    throw new ApiClientError(
      body?.error?.message ?? `Request failed (${response.status})`,
      body?.error?.code ?? "UNKNOWN",
      response.status
    );
  }

  return { data: body?.data as T, meta: body?.meta };
}

export const apiClient = {
  get: <T>(path: string) => request<T>(path, { method: "GET" }),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "POST", body: body !== undefined ? JSON.stringify(body) : undefined }),
  put: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: "PUT", body: body !== undefined ? JSON.stringify(body) : undefined }),
  delete: <T>(path: string) => request<T>(path, { method: "DELETE" }),
};

/** CSV export is a same-origin `GET` (cookies attach automatically, no CSRF needed for a safe
 *  method) — a plain browser navigation is enough to trigger the download without any of the
 *  JSON-envelope handling above. */
export function downloadFile(path: string, filename: string): void {
  const link = document.createElement("a");
  link.href = path;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
}
