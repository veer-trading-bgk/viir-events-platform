import type { Session } from "@/types";
import type { CursorPaginationParams, CursorPaginationResult } from "@/types/common";

/**
 * Interface only pattern continues from Milestones 2-3 — see dynamodb-session.repository.ts
 * for the concrete implementation this milestone adds.
 */
export interface SessionRepository {
  /** PutItem at `SESSION#<tokenHash>` — `session.id` IS the token hash (see types/session.ts). */
  create(session: Session): Promise<Session>;

  /** GetItem by token hash — the check performed on every authenticated request. */
  getById(sessionId: string): Promise<Session | null>;

  /** GSI2 query (`ADMINSESSIONS#<adminUserId>`) — "list this admin's active sessions/devices." */
  listByAdminUser(
    adminUserId: string,
    params?: CursorPaginationParams
  ): Promise<CursorPaginationResult<Session>>;

  /** Sets `revokedAt` on one session (logout, or an admin revoking a single device). */
  revoke(sessionId: string): Promise<void>;

  /** Sets `revokedAt` on every session for this admin (password change, "log out everywhere,"
   *  or a super_admin force-logging-out another account). `exceptSessionId` lets the caller
   *  optionally keep their own current session alive. Returns the number of sessions revoked. */
  revokeAllForAdminUser(adminUserId: string, exceptSessionId?: string): Promise<number>;

  /** Updates `lastActivityAt` — called on every validated request so the idle-timeout check
   *  (see AuthService) has a fresh value to compare against next time. */
  touch(sessionId: string, lastActivityAt: string): Promise<void>;
}
