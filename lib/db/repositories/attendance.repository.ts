import type { Attendance } from "@/types";

/** Interface only — no implementation (Milestone 3+/deferred certificate/attendance work). */
export interface AttendanceRepository {
  /** PutItem/UpdateItem at `EVENT#<eventId>/ATTENDANCE#<registrationId>` — direct, O(1). */
  upsert(attendance: Omit<Attendance, "id" | "createdAt">): Promise<Attendance>;

  /** GetItem at `EVENT#<eventId>/ATTENDANCE#<registrationId>` — direct, O(1). */
  getByRegistration(eventId: string, registrationId: string): Promise<Attendance | null>;

  /** Query on the event's own partition, `SK begins_with "ATTENDANCE#"` — no GSI needed.
   *  Powers a per-event attendance report. */
  listByEvent(eventId: string): Promise<Attendance[]>;
}
