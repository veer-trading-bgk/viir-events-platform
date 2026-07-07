/**
 * Attendance status constants.
 *
 * DATABASE_SCHEMA.md's `Attendance` entity stores raw `joinedAt` / `leftAt` / `durationSeconds`
 * fields rather than a persisted status column. This status is a derived, application-layer
 * concept computed from those timestamps for reporting and UI purposes — it is not itself a
 * database column, and computing it is business logic left for a later milestone.
 */

export const ATTENDANCE_STATUS = {
  NOT_JOINED: "not_joined",
  JOINED: "joined",
  COMPLETED: "completed",
} as const;

export type AttendanceStatus = (typeof ATTENDANCE_STATUS)[keyof typeof ATTENDANCE_STATUS];

export const ATTENDANCE_STATUS_VALUES = Object.values(ATTENDANCE_STATUS);
