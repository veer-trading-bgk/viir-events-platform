import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { SESSION_CONFIG } from "@/constants/auth";
import type { AdminUser, Session } from "@/types";

const validateSession = vi.fn();

vi.mock("@/lib/services", () => ({
  getAuthService: () => ({ validateSession }),
}));

// A static import works here because Vitest hoists `vi.mock` calls above every import in the
// file (including this one) — top-level `await import(...)` was tried first but this
// project's tsconfig (`target: ES6`) doesn't support top-level await.
import { requireAuth } from "./auth";

function makeAdmin(overrides: Partial<AdminUser> = {}): AdminUser {
  return {
    id: "admin-1",
    name: "Test Admin",
    email: "admin@example.com",
    role: "event_manager",
    status: "active",
    lastLoginAt: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function makeSession(overrides: Partial<Session> = {}): Session {
  return {
    id: "hashed-token",
    adminUserId: "admin-1",
    csrfToken: "csrf-correct",
    createdAt: "2026-01-01T00:00:00.000Z",
    expiresAt: "2026-01-01T12:00:00.000Z",
    lastActivityAt: "2026-01-01T00:00:00.000Z",
    revokedAt: null,
    userAgent: null,
    ipAddress: null,
    ...overrides,
  };
}

function makeRequest(options: {
  method?: string;
  sessionCookie?: string;
  csrfHeader?: string;
} = {}): NextRequest {
  const headers = new Headers();
  const cookieParts: string[] = [];
  if (options.sessionCookie) cookieParts.push(`${SESSION_CONFIG.COOKIE_NAME}=${options.sessionCookie}`);
  if (cookieParts.length) headers.set("cookie", cookieParts.join("; "));
  if (options.csrfHeader) headers.set("x-csrf-token", options.csrfHeader);

  return new NextRequest("http://localhost/api/test", {
    method: options.method ?? "GET",
    headers,
  });
}

describe("requireAuth", () => {
  beforeEach(() => {
    validateSession.mockReset();
  });

  it("throws 401 when there is no session cookie at all", async () => {
    await expect(requireAuth(makeRequest())).rejects.toMatchObject({ statusCode: 401 });
    expect(validateSession).not.toHaveBeenCalled();
  });

  it("throws 401 when the session cookie doesn't correspond to a valid session", async () => {
    validateSession.mockResolvedValue(null);
    await expect(requireAuth(makeRequest({ sessionCookie: "bad-token" }))).rejects.toMatchObject({
      statusCode: 401,
    });
  });

  it("returns an AuthContext for a valid GET request with a valid session", async () => {
    validateSession.mockResolvedValue({ session: makeSession(), admin: makeAdmin() });

    const context = await requireAuth(makeRequest({ sessionCookie: "good-token" }));

    expect(context).toEqual({ adminUserId: "admin-1", role: "event_manager", sessionId: "hashed-token" });
  });

  it("does not require a CSRF header for a GET request", async () => {
    validateSession.mockResolvedValue({ session: makeSession(), admin: makeAdmin() });
    await expect(requireAuth(makeRequest({ method: "GET", sessionCookie: "good-token" }))).resolves.toBeDefined();
  });

  it("throws 403 for a POST request with a missing CSRF header", async () => {
    validateSession.mockResolvedValue({ session: makeSession(), admin: makeAdmin() });
    await expect(
      requireAuth(makeRequest({ method: "POST", sessionCookie: "good-token" }))
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  it("throws 403 for a POST request with a CSRF header that doesn't match the session's token", async () => {
    validateSession.mockResolvedValue({ session: makeSession({ csrfToken: "csrf-correct" }), admin: makeAdmin() });
    await expect(
      requireAuth(makeRequest({ method: "POST", sessionCookie: "good-token", csrfHeader: "csrf-wrong" }))
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  it("succeeds for a POST request with a matching CSRF header", async () => {
    validateSession.mockResolvedValue({ session: makeSession({ csrfToken: "csrf-correct" }), admin: makeAdmin() });
    await expect(
      requireAuth(makeRequest({ method: "POST", sessionCookie: "good-token", csrfHeader: "csrf-correct" }))
    ).resolves.toBeDefined();
  });

  it("throws 403 when the admin's role doesn't meet the required minimum", async () => {
    validateSession.mockResolvedValue({ session: makeSession(), admin: makeAdmin({ role: "viewer" }) });
    await expect(
      requireAuth(makeRequest({ sessionCookie: "good-token" }), "super_admin")
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  it("succeeds when the admin's role exceeds the required minimum", async () => {
    validateSession.mockResolvedValue({ session: makeSession(), admin: makeAdmin({ role: "super_admin" }) });
    await expect(
      requireAuth(makeRequest({ sessionCookie: "good-token" }), "event_manager")
    ).resolves.toBeDefined();
  });
});
