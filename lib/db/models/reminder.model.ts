import { ENTITY_TYPE } from "@/constants/db";
import { Keys } from "@/lib/db/keys";
import type { Reminder } from "@/types/reminder";
import type { FullItemEnvelope } from "./base";

export interface ReminderItem extends FullItemEnvelope, Reminder {
  entityType: typeof ENTITY_TYPE.REMINDER;
}

export function toReminderItem(reminder: Reminder): ReminderItem {
  return {
    ...Keys.reminder(reminder.eventId, reminder.sendAt, reminder.id),
    ...Keys.gsi2ReminderByStatus(reminder.status, reminder.sendAt, reminder.id),
    entityType: ENTITY_TYPE.REMINDER,
    ...reminder,
  };
}

export function fromReminderItem(item: ReminderItem): Reminder {
  const {
    PK: _PK,
    SK: _SK,
    GSI1PK: _GSI1PK,
    GSI1SK: _GSI1SK,
    GSI2PK: _GSI2PK,
    GSI2SK: _GSI2SK,
    GSI3PK: _GSI3PK,
    GSI3SK: _GSI3SK,
    entityType: _entityType,
    ...reminder
  } = item;
  return reminder;
}
