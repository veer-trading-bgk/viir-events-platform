import type { ID, ISODateString, Timestamps } from "./common";
import type { EventStatus, EventTypeKey, RegistrationQuestionType } from "@/constants/event";
import type { Venue } from "./venue";
import type { Speaker } from "./speaker";

/**
 * Defines one event-specific registration question (see PRD.md §10 — "registration questions
 * are configuration, not schema"). Answers are captured on `Registration.customFieldResponses`
 * keyed by `id`.
 */
export interface RegistrationQuestion {
  id: string;
  label: string;
  type: RegistrationQuestionType;
  required: boolean;
  options?: string[];
}

/** Full Event record — matches DATABASE_SCHEMA.md `Event` (camelCase, per API_SPEC.md's
 *  camelCase-JSON / snake_case-storage boundary). */
export interface Event extends Timestamps {
  id: ID;
  slug: string;
  title: string;
  shortDescription: string | null;
  description: string | null;
  eventTypeKey: EventTypeKey;
  seriesId: ID | null;
  venueId: ID | null;
  startsAt: ISODateString;
  endsAt: ISODateString | null;
  timezone: string;
  capacity: number | null;
  registrationCount: number;
  status: EventStatus;
  isFree: boolean;
  priceAmount: number | null;
  priceCurrency: string | null;
  registrationQuestions: RegistrationQuestion[];
  heroImageUrl: string | null;
  metaTitle: string | null;
  metaDescription: string | null;
  createdByAdminId: ID | null;
}

/** Lightweight shape for list views (`GET /events`) — see API_SPEC.md. */
export type EventSummary = Pick<
  Event,
  | "id"
  | "slug"
  | "title"
  | "eventTypeKey"
  | "startsAt"
  | "timezone"
  | "capacity"
  | "registrationCount"
  | "status"
  | "heroImageUrl"
>;

/** Read-only venue fields safe to expose on the public event detail response — mirrors the
 *  `VenueSnapshot` already embedded on the Event item (see lib/db/models/event.model.ts), kept
 *  as its own type here so `types/` doesn't depend on `lib/db/models/`. */
export type EventVenueDetails = Pick<
  Venue,
  "name" | "type" | "platform" | "joinUrl" | "addressLine" | "city" | "state" | "country" | "mapUrl"
>;

/** Public detail shape for `GET /events/slug/:slug` — adds fields the landing page needs that
 *  aren't on the stored row itself: a computed seats-remaining count, the resolved venue (the
 *  row only stores `venueId`), and the event's assigned speakers. */
export type EventDetail = Event & {
  seatsRemaining: number | null;
  venue: EventVenueDetails | null;
  speakers: Speaker[];
};
