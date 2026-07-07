import type { ID, ISODateString } from "./common";

/** Matches DATABASE_SCHEMA.md `Attendance`. See constants/attendance.ts for the derived,
 *  application-level `AttendanceStatus` computed from these timestamps. */
export interface Attendance {
  id: ID;
  eventId: ID;
  registrationId: ID;
  joinedAt: ISODateString | null;
  leftAt: ISODateString | null;
  durationSeconds: number | null;
  source: string | null;
  createdAt: ISODateString;
}
