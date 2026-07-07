import { ENTITY_TYPE } from "@/constants/db";
import { Keys } from "@/lib/db/keys";
import type { AdminUser } from "@/types/admin-user";
import type { FullItemEnvelope } from "./base";

/**
 * `passwordHash`, `failedLoginAttempts`, and `lockedUntil` deliberately do NOT exist on the
 * shared `AdminUser` type (see types/admin-user.ts) — all three are storage-only, security
 * bookkeeping concerns. They live here, on the DynamoDB item type, and nowhere else.
 * `fromAdminUserItem` strips all three; a separate, explicitly-named
 * `fromAdminUserItemWithCredentials` is the only mapper that returns them, so a future call
 * site can't return a password hash (or lockout state) by accident from a general read.
 *
 * `failedLoginAttempts`/`lockedUntil` were added in Milestone 4 (Authentication & Admin
 * Foundation) for account-level lockout — see constants/auth.ts's `ACCOUNT_LOCKOUT` and
 * AuthService.login().
 */
export interface AdminUserItem extends FullItemEnvelope, AdminUser {
  entityType: typeof ENTITY_TYPE.ADMIN_USER;
  passwordHash: string;
  failedLoginAttempts: number;
  lockedUntil: string | null;
}

export function toAdminUserItem(
  adminUser: AdminUser,
  passwordHash: string,
  lockoutState: { failedLoginAttempts: number; lockedUntil: string | null } = {
    failedLoginAttempts: 0,
    lockedUntil: null,
  }
): AdminUserItem {
  return {
    ...Keys.adminUser(adminUser.id),
    ...Keys.gsi1AdminByEmail(adminUser.email),
    entityType: ENTITY_TYPE.ADMIN_USER,
    ...adminUser,
    passwordHash,
    ...lockoutState,
  };
}

export function fromAdminUserItem(item: AdminUserItem): AdminUser {
  const {
    PK: _PK,
    SK: _SK,
    GSI1PK: _GSI1PK,
    GSI1SK: _GSI1SK,
    entityType: _entityType,
    passwordHash: _passwordHash,
    failedLoginAttempts: _failedLoginAttempts,
    lockedUntil: _lockedUntil,
    ...adminUser
  } = item;
  return adminUser;
}

export interface AdminUserWithCredentials extends AdminUser {
  passwordHash: string;
  failedLoginAttempts: number;
  lockedUntil: string | null;
}

/** Only call this from the login-verification path — never from a general "get admin" read. */
export function fromAdminUserItemWithCredentials(item: AdminUserItem): AdminUserWithCredentials {
  const { PK: _PK, SK: _SK, GSI1PK: _GSI1PK, GSI1SK: _GSI1SK, entityType: _entityType, ...adminUser } =
    item;
  return adminUser;
}
