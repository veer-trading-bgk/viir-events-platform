import type { Event, EventDetail, EventVenueDetails, Speaker, Venue } from "@/types";

/** `null` means unlimited capacity (see event.model.ts's `attribute_not_exists(capacity)`
 *  convention) — never negative, since the registration transaction itself blocks any write
 *  past capacity. */
export function computeSeatsRemaining(capacity: number | null, registrationCount: number): number | null {
  if (capacity === null) return null;
  return Math.max(capacity - registrationCount, 0);
}

export function toEventVenueDetails(venue: Venue): EventVenueDetails {
  return {
    name: venue.name,
    type: venue.type,
    platform: venue.platform,
    joinUrl: venue.joinUrl,
    addressLine: venue.addressLine,
    city: venue.city,
    state: venue.state,
    country: venue.country,
    mapUrl: venue.mapUrl,
  };
}

/** Composes the public event-detail payload from data already fetched by three existing,
 *  zero-scan reads (the event itself, its venue by id, its assigned speakers) — see the route
 *  handler in app/api/events/slug/[slug]/route.ts for why this composition lives at the route
 *  layer instead of a new repository access pattern. */
export function buildEventDetail(event: Event, venue: Venue | null, speakers: Speaker[]): EventDetail {
  return {
    ...event,
    seatsRemaining: computeSeatsRemaining(event.capacity, event.registrationCount),
    venue: venue ? toEventVenueDetails(venue) : null,
    speakers,
  };
}
