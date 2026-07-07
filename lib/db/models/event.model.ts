import { ENTITY_TYPE } from "@/constants/db";
import { Keys } from "@/lib/db/keys";
import type { Event } from "@/types/event";
import type { Venue } from "@/types/venue";
import type { FullItemEnvelope } from "./base";

/** A read-mostly copy of the venue's display fields, written onto the Event item at
 *  assign-time so rendering an event page never needs a second read for its venue. The
 *  canonical Venue record (see venue.model.ts) is still what admins edit. */
export type VenueSnapshot = Pick<
  Venue,
  "name" | "type" | "platform" | "joinUrl" | "addressLine" | "city" | "state" | "country" | "mapUrl"
>;

export interface EventItem extends FullItemEnvelope, Event {
  entityType: typeof ENTITY_TYPE.EVENT;
  venueSnapshot: VenueSnapshot | null;
}

export function toEventItem(event: Event, venueSnapshot: VenueSnapshot | null): EventItem {
  const item: EventItem = {
    ...Keys.event(event.id),
    ...Keys.gsi1EventBySlug(event.slug),
    ...Keys.gsi2EventByStatus(event.status, event.startsAt, event.id),
    entityType: ENTITY_TYPE.EVENT,
    ...event,
    venueSnapshot,
  };

  // Critical fix (discovered in Milestone 3): an "unlimited capacity" event must have the
  // `capacity` attribute genuinely ABSENT, not stored as an explicit DynamoDB NULL. The atomic
  // capacity check in dynamodb-registration.repository.ts relies on
  // `attribute_not_exists(capacity)` to mean "unlimited" — which is only true if the attribute
  // was never written, not merely null. `removeUndefinedValues` on the DocumentClient (see
  // lib/db/client.ts) strips `undefined`, so deleting the key here (rather than leaving it as
  // `null`) is what makes that condition expression correct.
  if (item.capacity === null) {
    delete (item as { capacity?: number | null }).capacity;
  }

  return item;
}

export function fromEventItem(item: EventItem): Event {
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
    venueSnapshot: _venueSnapshot,
    ...event
  } = item;
  // Restores the shared type's `capacity: number | null` contract — `toEventItem` above omits
  // the attribute entirely (rather than storing an explicit null) so the atomic capacity
  // condition works, which means it comes back from DynamoDB as `undefined`, not `null`.
  return { ...event, capacity: event.capacity ?? null };
}

/** The Event → Speaker association item colocated under the event's own partition (see
 *  docs/DYNAMODB_SCHEMA.md). Carries a denormalized speaker snapshot for the same reason the
 *  venue snapshot above exists — rendering the event page shouldn't require N extra reads for
 *  N assigned speakers. */
export interface EventSpeakerLinkItem extends FullItemEnvelope {
  entityType: typeof ENTITY_TYPE.EVENT_SPEAKER_LINK;
  eventId: string;
  speakerId: string;
  role: string | null;
  speakerSnapshot: {
    name: string;
    photoUrl: string | null;
    credentials: string[];
  };
  createdAt: string;
}

export function toEventSpeakerLinkItem(
  eventId: string,
  speakerId: string,
  role: string | null,
  speakerSnapshot: EventSpeakerLinkItem["speakerSnapshot"],
  createdAt: string
): EventSpeakerLinkItem {
  return {
    ...Keys.eventSpeakerLink(eventId, speakerId),
    entityType: ENTITY_TYPE.EVENT_SPEAKER_LINK,
    eventId,
    speakerId,
    role,
    speakerSnapshot,
    createdAt,
  };
}
