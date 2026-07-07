import type { Reminder } from "@/types";
import type { ReminderStatus } from "@/constants/reminder";
import type { CursorPaginationParams, CursorPaginationResult } from "@/types/common";

/** Interface only — no implementation (Milestone 3+/6). */
export interface ReminderRepository {
  create(reminder: Omit<Reminder, "id" | "createdAt">): Promise<Reminder>;

  /** Query on the event's own partition, `SK begins_with "REMINDER#"` — no GSI needed. */
  listByEvent(eventId: string): Promise<Reminder[]>;

  /** GSI2 query (`REMINDERSTATUS#<status>`, `GSI2SK <= now`) — the query the scheduler polls
   *  to find every reminder due for dispatch across all events, with no scan. */
  listDue(status: ReminderStatus, before: string, params?: CursorPaginationParams): Promise<CursorPaginationResult<Reminder>>;

  markSent(reminderId: string, eventId: string, sendAt: string): Promise<Reminder>;

  markFailed(reminderId: string, eventId: string, sendAt: string, errorMessage: string): Promise<Reminder>;
}
