/**
 * Reminder status and channel constants.
 * Mirrors DATABASE_SCHEMA.md `Reminder.status` / `Reminder.channel`.
 */

export const REMINDER_STATUS = {
  PENDING: "pending",
  SENT: "sent",
  FAILED: "failed",
  CANCELLED: "cancelled",
} as const;

export type ReminderStatus = (typeof REMINDER_STATUS)[keyof typeof REMINDER_STATUS];

export const REMINDER_STATUS_VALUES = Object.values(REMINDER_STATUS);

export const REMINDER_CHANNEL = {
  WHATSAPP: "whatsapp",
  EMAIL: "email",
  SMS: "sms",
} as const;

export type ReminderChannel = (typeof REMINDER_CHANNEL)[keyof typeof REMINDER_CHANNEL];

export const REMINDER_CHANNEL_VALUES = Object.values(REMINDER_CHANNEL);
