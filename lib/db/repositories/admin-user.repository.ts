import type { AdminUser } from "@/types";
import type { AdminUserWithCredentials } from "@/lib/db/models/admin-user.model";
import type { CursorPaginationParams, CursorPaginationResult } from "@/types/common";

/**
 * Interface only through Milestone 3 — implemented in Milestone 4 (Authentication & Admin
 * Foundation), which is what actually needs it. `getByEmailWithCredentials` is intentionally
 * named and typed distinctly from every other read here, so a login-verification call site is
 * the only place that can ever receive a password hash — see admin-user.model.ts.
 */
export interface AdminUserRepository {
  /** GetItem on the `ADMINS` directory partition. Never returns `passwordHash`. */
  getById(adminId: string): Promise<AdminUser | null>;

  /** GSI1 query (`ADMINEMAIL#<email>`). Never returns `passwordHash` — use
   *  `getByEmailWithCredentials` for the login path specifically. */
  getByEmail(email: string): Promise<AdminUser | null>;

  /** The one and only method in this repository that returns a password hash. Used
   *  exclusively by the login route to verify a submitted password against the stored hash. */
  getByEmailWithCredentials(email: string): Promise<AdminUserWithCredentials | null>;

  /** Query on the `ADMINS` directory partition — bounded reference data, one query. */
  list(params?: CursorPaginationParams): Promise<CursorPaginationResult<AdminUser>>;

  create(adminUser: Omit<AdminUser, "id" | "createdAt" | "updatedAt">, passwordHash: string): Promise<AdminUser>;

  updateRole(adminId: string, role: AdminUser["role"]): Promise<AdminUser>;

  setStatus(adminId: string, status: AdminUser["status"]): Promise<AdminUser>;

  /** Called on a successful login — sets `lastLoginAt` and resets `failedLoginAttempts`/
   *  `lockedUntil` back to their unlocked defaults. */
  recordLogin(adminId: string, at: string): Promise<void>;

  /**
   * Added in Milestone 4 for account-level lockout (independent of the IP-based rate limiter
   * in lib/auth/rate-limiter.ts — this protects one account from a distributed attack across
   * many IPs). Atomically increments `failedLoginAttempts`; if the result reaches
   * `ACCOUNT_LOCKOUT.MAX_FAILED_ATTEMPTS` (constants/auth.ts), also sets `lockedUntil`. Returns
   * the resulting lockout state so the caller (AuthService) can decide what to tell the user.
   */
  recordFailedLogin(adminId: string): Promise<{ failedLoginAttempts: number; lockedUntil: string | null }>;

  changePassword(adminId: string, newPasswordHash: string): Promise<void>;
}
