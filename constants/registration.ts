/**
 * Registration status constants.
 * Mirrors DATABASE_SCHEMA.md `Registration.status`.
 */

export const REGISTRATION_STATUS = {
  REGISTERED: "registered",
  CONFIRMED: "confirmed",
  CANCELLED: "cancelled",
  ATTENDED: "attended",
  NO_SHOW: "no_show",
} as const;

export type RegistrationStatus = (typeof REGISTRATION_STATUS)[keyof typeof REGISTRATION_STATUS];

export const REGISTRATION_STATUS_VALUES = Object.values(REGISTRATION_STATUS);
