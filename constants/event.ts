/**
 * Event status and event type constants.
 * Mirrors DATABASE_SCHEMA.md `Event.status` and the `event_types` lookup table.
 */

export const EVENT_STATUS = {
  DRAFT: "draft",
  PUBLISHED: "published",
  CANCELLED: "cancelled",
  COMPLETED: "completed",
} as const;

export type EventStatus = (typeof EVENT_STATUS)[keyof typeof EVENT_STATUS];

export const EVENT_STATUS_VALUES = Object.values(EVENT_STATUS);

/**
 * Baseline event types required by PRD.md. Because `event_types` is a lookup table
 * (see DATABASE_SCHEMA.md's "Event Type extensibility" design decision), new types can be
 * added as data later without touching this file — these are the types known at
 * foundation-layer build time.
 */
export const EVENT_TYPES = {
  WEBINAR: "webinar",
  WORKSHOP: "workshop",
  INVESTOR_AWARENESS_PROGRAM: "investor_awareness_program",
  OFFLINE_EVENT: "offline_event",
} as const;

export type EventTypeKey = (typeof EVENT_TYPES)[keyof typeof EVENT_TYPES];

export const EVENT_TYPE_VALUES = Object.values(EVENT_TYPES);

export const EVENT_TYPE_LABELS: Record<EventTypeKey, string> = {
  [EVENT_TYPES.WEBINAR]: "Webinar",
  [EVENT_TYPES.WORKSHOP]: "Workshop",
  [EVENT_TYPES.INVESTOR_AWARENESS_PROGRAM]: "Investor Awareness Program",
  [EVENT_TYPES.OFFLINE_EVENT]: "Offline Event",
};

export const REGISTRATION_QUESTION_TYPES = {
  TEXT: "text",
  BOOLEAN: "boolean",
  SELECT: "select",
} as const;

export type RegistrationQuestionType =
  (typeof REGISTRATION_QUESTION_TYPES)[keyof typeof REGISTRATION_QUESTION_TYPES];
