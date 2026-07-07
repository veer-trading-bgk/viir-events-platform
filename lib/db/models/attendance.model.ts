import { ENTITY_TYPE } from "@/constants/db";
import { Keys } from "@/lib/db/keys";
import type { Attendance } from "@/types/attendance";
import type { FullItemEnvelope } from "./base";

export interface AttendanceItem extends FullItemEnvelope, Attendance {
  entityType: typeof ENTITY_TYPE.ATTENDANCE;
}

export function toAttendanceItem(attendance: Attendance): AttendanceItem {
  return {
    ...Keys.attendance(attendance.eventId, attendance.registrationId),
    entityType: ENTITY_TYPE.ATTENDANCE,
    ...attendance,
  };
}

export function fromAttendanceItem(item: AttendanceItem): Attendance {
  const { PK: _PK, SK: _SK, entityType: _entityType, ...attendance } = item;
  return attendance;
}
