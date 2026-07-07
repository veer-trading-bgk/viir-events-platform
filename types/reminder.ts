import type { ID, ISODateString } from "./common";
import type { ReminderChannel, ReminderStatus } from "@/constants/reminder";

/** Matches DATABASE_SCHEMA.md `Reminder`. `registrationId: null` means a broadcast reminder
 *  to every registrant of the event rather than one targeted send. */
export interface Reminder {
  id: ID;
  eventId: ID;
  registrationId: ID | null;
  channel: ReminderChannel;
  templateName: string;
  sendAt: ISODateString;
  status: ReminderStatus;
  sentAt: ISODateString | null;
  errorMessage: string | null;
  createdAt: ISODateString;
}
