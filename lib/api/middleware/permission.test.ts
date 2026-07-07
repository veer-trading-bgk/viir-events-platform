import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { SESSION_CONFIG } from "@/constants/auth";
import { PERMISSION } from "@/lib/auth/permissions";
import type { AdminUser, Session } from "@/types";

const validateSession = vi.fn();

vi.mock("@/lib/services", () => ({
  getAuthService: () => ({ validateSession }),
}));

// Same hoisting rationale as auth.test.ts: `vi.mock` is hoisted above this static import.
import { requirePermission } from "./permission";

function makeAdmin(overrides: Partial<AdminUser> = {}): AdminUser {
  return {
    id: "admin-1",
    name: "Test Admin",
    email: "admin@example.com",
    role: "viewer",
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

function makeRequest(options: { method?: string; sessionCookie?: string; csrfHeader?: string } = {}): NextRequest {
  const headers = new Headers();
  const cookieParts: string[] = [];
  if (options.sessionCookie) cookieParts.push(`${SESSION_CONFIG.COOKIE_NAME}=${options.sessionCookie}`);
  if (cookieParts.length) headers.set("cookie", cookieParts.join("; "));
  if (options.csrfHeader) headers.set("x-csrf-token", options.csrfHeader);

  return new NextRequest("http://localhost/api/test", { method: options.method ?? "GET", headers });
}

describe("requirePermission", () => {
  beforeEach(() => {
    validateSession.mockReset();
  });

  it("throws 401 when there is no session at all (delegates authentication to requireAuth)", async () => {
    await expect(requirePermission(makeRequest(), PERMISSION.VIEW_ANALYTICS)).rejects.toMatchObject({
      statusCode: 401,
    });
  });

  it("throws 403 when the session is valid but the role lacks the named permission", async () => {
    validateSession.mockResolvedValue({ session: makeSession(), admin: makeAdmin({ role: "viewer" }) });

    await expect(
      requirePermission(makeRequest({ sessionCookie: "good-token" }), PERMISSION.MANAGE_EVENTS)
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  it("succeeds when the role has the named permission", async () => {
    validateSession.mockResolvedValue({ session: makeSession(), admin: makeAdmin({ role: "viewer" }) });

    await expect(
      requirePermission(makeRequest({ sessionCookie: "good-token" }), PERMISSION.VIEW_ANALYTICS)
    ).resolves.toEqual({ adminUserId: "admin-1", role: "viewer", sessionId: "hashed-token" });
  });

  it("distinguishes permissions correctly across roles — marketing_analyst can view but not manage", async () => {
    validateSession.mockResolvedValue({ session: makeSession(), admin: makeAdmin({ role: "marketing_analyst" }) });
    const request = makeRequest({ sessionCookie: "good-token" });

    await expect(requirePermission(request, PERMISSION.VIEW_REGISTRATIONS)).resolves.toBeDefined();
    await expect(requirePermission(request, PERMISSION.MANAGE_EVENTS)).rejects.toMatchObject({ statusCode: 403 });
    await expect(requirePermission(request, PERMISSION.MANAGE_ADMINS)).rejects.toMatchObject({ statusCode: 403 });
  });

  it("still enforces CSRF for a state-changing request even when the permission check would pass", async () => {
    validateSession.mockResolvedValue({ session: makeSession({ csrfToken: "csrf-correct" }), admin: makeAdmin({ role: "super_admin" }) });

    await expect(
      requirePermission(makeRequest({ method: "POST", sessionCookie: "good-token" }), PERMISSION.MANAGE_EVENTS)
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  it("super_admin has every permission", async () => {
    validateSession.mockResolvedValue({ session: makeSession(), admin: makeAdmin({ role: "super_admin" }) });
    const request = makeRequest({ sessionCookie: "good-token" });

    for (const permission of Object.values(PERMISSION)) {
      await expect(requirePermission(request, permission)).resolves.toBeDefined();
    }
  });
});
