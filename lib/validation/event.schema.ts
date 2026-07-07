import { z } from "zod";
import {
  EVENT_STATUS,
  EVENT_STATUS_VALUES,
  EVENT_TYPE_VALUES,
  REGISTRATION_QUESTION_TYPES,
  type EventStatus,
  type EventTypeKey,
} from "@/constants/event";
import { VALIDATION } from "@/constants/validation";

/**
 * Casting to `[string, ...string[]]` (rather than the literal union) would make `z.enum()`
 * infer its output as plain `string` — silently losing `EventTypeKey`/`EventStatus` type
 * safety everywhere `CreateEventInput`/`UpdateEventInput` are used (discovered in Milestone 3
 * when the repository layer tried to assign `input.eventTypeKey` to an `EventTypeKey`-typed
 * field and TypeScript correctly refused). Casting to the literal-union tuple type instead
 * preserves it.
 */
const eventTypeTuple = EVENT_TYPE_VALUES as [EventTypeKey, ...EventTypeKey[]];
const eventStatusTuple = EVENT_STATUS_VALUES as [EventStatus, ...EventStatus[]];

const registrationQuestionSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  type: z.enum([
    REGISTRATION_QUESTION_TYPES.TEXT,
    REGISTRATION_QUESTION_TYPES.BOOLEAN,
    REGISTRATION_QUESTION_TYPES.SELECT,
  ]),
  required: z.boolean(),
  options: z.array(z.string()).optional(),
});

export const createEventSchema = z.object({
  title: z.string().min(VALIDATION.TITLE_MIN_LENGTH).max(VALIDATION.TITLE_MAX_LENGTH),
  eventTypeKey: z.enum(eventTypeTuple),
  shortDescription: z.string().max(300).optional(),
  description: z.string().optional(),
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime().optional(),
  timezone: z.string().min(1),
  capacity: z.number().int().positive().optional(),
  venueId: z.string().uuid().optional(),
  speakerIds: z.array(z.string().uuid()).optional(),
  registrationQuestions: z.array(registrationQuestionSchema).optional(),
  isFree: z.boolean().default(true),
  priceAmount: z.number().nonnegative().optional(),
  priceCurrency: z.string().length(3).optional(),
  heroImageUrl: z.string().url().optional(),
  metaTitle: z.string().max(70).optional(),
  metaDescription: z.string().max(160).optional(),
});

export const updateEventSchema = createEventSchema.partial().extend({
  status: z.enum(eventStatusTuple).optional(),
});

/** Query params for `GET /api/events` (Milestone 3). Cursor-based, not page/limit — see
 *  docs/DYNAMODB_SCHEMA.md §7 "Pagination contract" for why. */
export const listEventsQuerySchema = z.object({
  status: z.enum(eventStatusTuple).default(EVENT_STATUS.PUBLISHED),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
});

export type CreateEventInput = z.infer<typeof createEventSchema>;
export type UpdateEventInput = z.infer<typeof updateEventSchema>;
export type ListEventsQuery = z.infer<typeof listEventsQuerySchema>;
