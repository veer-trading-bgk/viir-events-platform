import type { AdminUserRepository, SessionRepository } from "@/lib/db/repositories";
import { hashPassword, verifyPassword, getDummyHash } from "@/lib/auth/password";
import { generateSessionToken, hashSessionToken, generateCsrfToken } from "@/lib/auth/session-token";
import { checkAndIncrementRateLimit, type RateLimiter } from "@/lib/auth/rate-limiter";
import { logAuditEvent } from "@/lib/auth/audit-log";
import { SESSION_CONFIG, LOGIN_RATE_LIMIT, AUDIT_EVENT } from "@/constants/auth";
import { ApiError } from "@/lib/errors";
import type { AdminUser, Session } from "@/types";

export interface LoginContext {
  ipAddress: string | null;
  userAgent: string | null;
}

export interface LoginResult {
  admin: AdminUser;
  /** Raw token — set as the `HttpOnly` session cookie's value. Never persisted anywhere;
   *  only its HMAC (`Session.id`) is stored. */
  sessionToken: string;
  session: Session;
}

export interface ValidatedSession {
  session: Session;
  admin: AdminUser;
}

/**
 * Business logic for authentication: rate limiting, account lockout, timing-safe credential
 * verification, session issuance/validation/revocation, and audit logging. The one thing this
 * service deliberately does NOT do is read/write cookies or HTTP headers — that stays in
 * lib/auth/cookies.ts and the route handlers, keeping this class testable with plain mocked
 * repositories (see auth.service.test.ts) and framework-agnostic.
 *
 * `rateLimiter` is injected (defaulting to the real, DynamoDB-backed
 * `checkAndIncrementRateLimit`) for the same reason the repositories are: constructing this
 * service in a unit test must never make a real network call. `rate-limiter.ts`'s own
 * correctness is covered separately in rate-limiter.test.ts.
 */
export class AuthService {
  constructor(
    private readonly adminUserRepository: AdminUserRepository,
    private readonly sessionRepository: SessionRepository,
    private readonly rateLimiter: RateLimiter = checkAndIncrementRateLimit
  ) {}

  async login(email: string, password: string, context: LoginContext): Promise<LoginResult> {
    if (context.ipAddress) {
      const rateLimit = await this.rateLimiter(
        "login",
        context.ipAddress,
        LOGIN_RATE_LIMIT.WINDOW_SECONDS,
        LOGIN_RATE_LIMIT.MAX_ATTEMPTS_PER_IP
      );
      if (!rateLimit.allowed) {
        logAuditEvent(AUDIT_EVENT.LOGIN_FAILURE, { email, ipAddress: context.ipAddress, reason: "rate_limited" });
        throw ApiError.rateLimited("Too many login attempts. Please try again later.");
      }
    }

    const admin = await this.adminUserRepository.getByEmailWithCredentials(email);

    // Revealing "this account is locked" (rather than a generic error) is a deliberate choice:
    // the admin roster is small and internal, not a public registration flow, so the usual
    // user-enumeration concern is a much smaller risk than confusing a legitimate admin who's
    // been locked out.
    if (admin?.lockedUntil && new Date(admin.lockedUntil) > new Date()) {
      logAuditEvent(AUDIT_EVENT.LOGIN_FAILURE, { email, adminUserId: admin.id, ipAddress: context.ipAddress, reason: "account_locked" });
      throw ApiError.forbidden("This account is temporarily locked due to repeated failed login attempts.");
    }

    // Always run the full password-verification computation, even for a nonexistent account
    // or one with no usable hash — comparing against a precomputed dummy hash keeps the
    // response time indistinguishable from a real "wrong password" case, closing a
    // user-enumeration-via-timing gap.
    const hashToVerify = admin?.passwordHash ?? (await getDummyHash());
    const passwordValid = await verifyPassword(password, hashToVerify);

    if (!admin || !passwordValid || admin.status !== "active") {
      if (admin) {
        const lockout = await this.adminUserRepository.recordFailedLogin(admin.id);
        logAuditEvent(AUDIT_EVENT.LOGIN_FAILURE, {
          email,
          adminUserId: admin.id,
          ipAddress: context.ipAddress,
          reason: admin.status !== "active" ? "account_disabled" : "invalid_password",
        });
        if (lockout.lockedUntil) {
          throw ApiError.forbidden("This account has been temporarily locked due to repeated failed login attempts.");
        }
      } else {
        logAuditEvent(AUDIT_EVENT.LOGIN_FAILURE, { email, ipAddress: context.ipAddress, reason: "unknown_account" });
      }
      // Deliberately generic and identical for "no such account" vs "wrong password" — this is
      // the one place enumeration protection *does* matter (an attacker probing many emails).
      throw ApiError.unauthorized("Invalid email or password");
    }

    await this.adminUserRepository.recordLogin(admin.id, new Date().toISOString());

    const rawToken = generateSessionToken();
    const tokenHash = hashSessionToken(rawToken);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + SESSION_CONFIG.ABSOLUTE_TTL_HOURS * 60 * 60 * 1000);

    const session: Session = {
      id: tokenHash,
      adminUserId: admin.id,
      csrfToken: generateCsrfToken(),
      createdAt: now.toISOString(),
      expiresAt: expiresAt.toISOString(),
      lastActivityAt: now.toISOString(),
      revokedAt: null,
      userAgent: context.userAgent,
      ipAddress: context.ipAddress,
    };
    await this.sessionRepository.create(session);

    logAuditEvent(AUDIT_EVENT.LOGIN_SUCCESS, { adminUserId: admin.id, ipAddress: context.ipAddress, sessionId: session.id });

    const { passwordHash: _hash, failedLoginAttempts: _attempts, lockedUntil: _locked, ...safeAdmin } = admin;
    return { admin: safeAdmin, sessionToken: rawToken, session };
  }

  async logout(rawToken: string, adminUserId?: string): Promise<void> {
    const tokenHash = hashSessionToken(rawToken);
    await this.sessionRepository.revoke(tokenHash);
    logAuditEvent(AUDIT_EVENT.LOGOUT, { adminUserId, sessionId: tokenHash });
  }

  /** Validates a raw session token from the client's cookie: looks it up by its hash, checks
   *  revocation/absolute-expiry/idle-timeout, confirms the admin account is still active, and
   *  refreshes `lastActivityAt`. Returns `null` for any failure — the caller (the `requireAuth`
   *  middleware) is responsible for turning that into a 401. */
  async validateSession(rawToken: string): Promise<ValidatedSession | null> {
    const tokenHash = hashSessionToken(rawToken);
    const session = await this.sessionRepository.getById(tokenHash);
    if (!session || session.revokedAt) return null;

    const now = Date.now();
    if (new Date(session.expiresAt).getTime() <= now) return null;

    const idleCutoff = now - SESSION_CONFIG.IDLE_TIMEOUT_MINUTES * 60 * 1000;
    if (new Date(session.lastActivityAt).getTime() < idleCutoff) return null;

    const admin = await this.adminUserRepository.getById(session.adminUserId);
    if (!admin || admin.status !== "active") return null;

    await this.sessionRepository.touch(session.id, new Date(now).toISOString());

    return { session, admin };
  }

  async revokeAllSessions(adminUserId: string, exceptSessionId?: string): Promise<number> {
    return this.sessionRepository.revokeAllForAdminUser(adminUserId, exceptSessionId);
  }

  /** Changing a password force-revokes every session for that account, including — per the
   *  milestone's "forced logout" requirement — any session other than the one the change was
   *  made from, so a compromised credential can't keep an attacker's session alive. */
  async changePassword(adminUserId: string, newPassword: string, keepSessionId?: string): Promise<void> {
    const hash = await hashPassword(newPassword);
    await this.adminUserRepository.changePassword(adminUserId, hash);
    await this.revokeAllSessions(adminUserId, keepSessionId);
    logAuditEvent(AUDIT_EVENT.PASSWORD_CHANGED, { adminUserId });
  }
}
