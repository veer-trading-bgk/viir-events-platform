import { describe, it, expect, vi, beforeEach, beforeAll } from "vitest";
import { AuthService } from "./auth.service";
import { hashPassword } from "@/lib/auth/password";
import type { AdminUserRepository, SessionRepository } from "@/lib/db/repositories";
import type { AdminUserWithCredentials } from "@/lib/db/models/admin-user.model";
import type { Session } from "@/types";
import { ACCOUNT_LOCKOUT } from "@/constants/auth";

beforeAll(() => {
  process.env.SESSION_SECRET = "test-only-secret-do-not-use-in-production";
});

function makeAdminRepo(): AdminUserRepository {
  return {
    getById: vi.fn(),
    getByEmail: vi.fn(),
    getByEmailWithCredentials: vi.fn(),
    list: vi.fn(),
    create: vi.fn(),
    updateRole: vi.fn(),
    setStatus: vi.fn(),
    recordLogin: vi.fn(),
    recordFailedLogin: vi.fn().mockResolvedValue({ failedLoginAttempts: 1, lockedUntil: null }),
    changePassword: vi.fn(),
  };
}

/** Every AuthService test injects this instead of the real, DynamoDB-backed rate limiter —
 *  rate-limiting logic itself is covered separately in lib/auth/rate-limiter.test.ts. */
function makeAllowingRateLimiter() {
  return vi.fn().mockResolvedValue({ allowed: true, attempts: 1 });
}

function makeSessionRepo(): SessionRepository {
  return {
    create: vi.fn().mockImplementation((session: Session) => Promise.resolve(session)),
    getById: vi.fn(),
    listByAdminUser: vi.fn(),
    revoke: vi.fn(),
    revokeAllForAdminUser: vi.fn().mockResolvedValue(0),
    touch: vi.fn(),
  };
}

async function makeAdminWithCredentials(
  overrides: Partial<AdminUserWithCredentials> = {}
): Promise<AdminUserWithCredentials> {
  return {
    id: "admin-1",
    name: "Test Admin",
    email: "admin@example.com",
    role: "event_manager",
    status: "active",
    lastLoginAt: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    passwordHash: await hashPassword("correct-password-123"),
    failedLoginAttempts: 0,
    lockedUntil: null,
    ...overrides,
  };
}

describe("AuthService.login", () => {
  let adminRepo: AdminUserRepository;
  let sessionRepo: SessionRepository;
  let service: AuthService;

  beforeEach(() => {
    adminRepo = makeAdminRepo();
    sessionRepo = makeSessionRepo();
    service = new AuthService(adminRepo, sessionRepo, makeAllowingRateLimiter());
  });

  it("logs in successfully with the correct password, creates a session, and never returns the password hash", async () => {
    const admin = await makeAdminWithCredentials();
    vi.mocked(adminRepo.getByEmailWithCredentials).mockResolvedValue(admin);

    const result = await service.login("admin@example.com", "correct-password-123", {
      ipAddress: "1.2.3.4",
      userAgent: "vitest",
    });

    expect(result.admin.id).toBe("admin-1");
    expect(result.admin).not.toHaveProperty("passwordHash");
    expect(result.sessionToken).toBeTruthy();
    expect(sessionRepo.create).toHaveBeenCalledTimes(1);
    expect(adminRepo.recordLogin).toHaveBeenCalledWith("admin-1", expect.any(String));
  });

  it("rejects an incorrect password with a generic error and records a failed attempt", async () => {
    const admin = await makeAdminWithCredentials();
    vi.mocked(adminRepo.getByEmailWithCredentials).mockResolvedValue(admin);

    await expect(
      service.login("admin@example.com", "wrong-password", { ipAddress: "1.2.3.4", userAgent: null })
    ).rejects.toMatchObject({ statusCode: 401 });

    expect(adminRepo.recordFailedLogin).toHaveBeenCalledWith("admin-1");
    expect(sessionRepo.create).not.toHaveBeenCalled();
  });

  it("rejects an unknown email with the same generic error, without recording a failed attempt on any account", async () => {
    vi.mocked(adminRepo.getByEmailWithCredentials).mockResolvedValue(null);

    await expect(
      service.login("nobody@example.com", "whatever", { ipAddress: "1.2.3.4", userAgent: null })
    ).rejects.toMatchObject({ statusCode: 401 });

    expect(adminRepo.recordFailedLogin).not.toHaveBeenCalled();
  });

  it("rejects a disabled account even with the correct password", async () => {
    const admin = await makeAdminWithCredentials({ status: "disabled" });
    vi.mocked(adminRepo.getByEmailWithCredentials).mockResolvedValue(admin);

    await expect(
      service.login("admin@example.com", "correct-password-123", { ipAddress: "1.2.3.4", userAgent: null })
    ).rejects.toMatchObject({ statusCode: 401 });
  });

  it("rejects a currently-locked account with a specific, non-generic error", async () => {
    const lockedUntil = new Date(Date.now() + 10 * 60 * 1000).toISOString();
    const admin = await makeAdminWithCredentials({ lockedUntil });
    vi.mocked(adminRepo.getByEmailWithCredentials).mockResolvedValue(admin);

    await expect(
      service.login("admin@example.com", "correct-password-123", { ipAddress: "1.2.3.4", userAgent: null })
    ).rejects.toMatchObject({ statusCode: 403 });

    // Locked accounts are rejected before even attempting a password check.
    expect(adminRepo.recordFailedLogin).not.toHaveBeenCalled();
  });

  it("surfaces a lockout as a 403 the moment the failed-attempt threshold is crossed", async () => {
    const admin = await makeAdminWithCredentials();
    vi.mocked(adminRepo.getByEmailWithCredentials).mockResolvedValue(admin);
    vi.mocked(adminRepo.recordFailedLogin).mockResolvedValue({
      failedLoginAttempts: ACCOUNT_LOCKOUT.MAX_FAILED_ATTEMPTS,
      lockedUntil: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    });

    await expect(
      service.login("admin@example.com", "wrong-password", { ipAddress: "1.2.3.4", userAgent: null })
    ).rejects.toMatchObject({ statusCode: 403 });
  });
});

describe("AuthService.validateSession", () => {
  let adminRepo: AdminUserRepository;
  let sessionRepo: SessionRepository;
  let service: AuthService;

  const baseSession: Session = {
    id: "hashed-token",
    adminUserId: "admin-1",
    csrfToken: "csrf-abc",
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    lastActivityAt: new Date().toISOString(),
    revokedAt: null,
    userAgent: null,
    ipAddress: null,
  };

  beforeEach(() => {
    adminRepo = makeAdminRepo();
    sessionRepo = makeSessionRepo();
    service = new AuthService(adminRepo, sessionRepo);
    vi.mocked(adminRepo.getById).mockResolvedValue({
      id: "admin-1",
      name: "Test Admin",
      email: "admin@example.com",
      role: "event_manager",
      status: "active",
      lastLoginAt: null,
      createdAt: baseSession.createdAt,
      updatedAt: baseSession.createdAt,
    });
  });

  it("returns the session and admin for a valid, unexpired, unrevoked session", async () => {
    vi.mocked(sessionRepo.getById).mockResolvedValue(baseSession);

    const result = await service.validateSession("raw-token");

    expect(result).not.toBeNull();
    expect(result?.admin.id).toBe("admin-1");
    expect(sessionRepo.touch).toHaveBeenCalled();
  });

  it("returns null for a session that doesn't exist", async () => {
    vi.mocked(sessionRepo.getById).mockResolvedValue(null);
    expect(await service.validateSession("raw-token")).toBeNull();
  });

  it("returns null for a revoked session", async () => {
    vi.mocked(sessionRepo.getById).mockResolvedValue({
      ...baseSession,
      revokedAt: new Date().toISOString(),
    });
    expect(await service.validateSession("raw-token")).toBeNull();
  });

  it("returns null for an expired session", async () => {
    vi.mocked(sessionRepo.getById).mockResolvedValue({
      ...baseSession,
      expiresAt: new Date(Date.now() - 1000).toISOString(),
    });
    expect(await service.validateSession("raw-token")).toBeNull();
  });

  it("returns null for a session idle past the idle-timeout window", async () => {
    vi.mocked(sessionRepo.getById).mockResolvedValue({
      ...baseSession,
      lastActivityAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(), // 2h idle
    });
    expect(await service.validateSession("raw-token")).toBeNull();
  });

  it("returns null when the admin account is no longer active", async () => {
    vi.mocked(sessionRepo.getById).mockResolvedValue(baseSession);
    vi.mocked(adminRepo.getById).mockResolvedValue({
      id: "admin-1",
      name: "Test Admin",
      email: "admin@example.com",
      role: "event_manager",
      status: "disabled",
      lastLoginAt: null,
      createdAt: baseSession.createdAt,
      updatedAt: baseSession.createdAt,
    });
    expect(await service.validateSession("raw-token")).toBeNull();
  });
});

describe("AuthService.logout / revokeAllSessions", () => {
  it("revokes the session identified by the raw token's hash", async () => {
    const adminRepo = makeAdminRepo();
    const sessionRepo = makeSessionRepo();
    const service = new AuthService(adminRepo, sessionRepo);

    await service.logout("raw-token", "admin-1");

    expect(sessionRepo.revoke).toHaveBeenCalledTimes(1);
  });

  it("revokeAllSessions delegates to the repository and returns the count revoked", async () => {
    const adminRepo = makeAdminRepo();
    const sessionRepo = makeSessionRepo();
    vi.mocked(sessionRepo.revokeAllForAdminUser).mockResolvedValue(3);
    const service = new AuthService(adminRepo, sessionRepo);

    const count = await service.revokeAllSessions("admin-1", "keep-this-one");

    expect(count).toBe(3);
    expect(sessionRepo.revokeAllForAdminUser).toHaveBeenCalledWith("admin-1", "keep-this-one");
  });
});
