import { cache } from "react";
import { getEventService, getVenueService } from "@/lib/services";
import { getEventRepository } from "@/lib/db/repositories";
import { buildEventDetail } from "@/lib/event-detail";
import { EVENT_STATUS } from "@/constants/event";
import type { EventDetail } from "@/types";

export type PublicEventLookup =
  | { status: "found"; event: EventDetail }
  | { status: "not_found" }
  | { status: "cancelled" };

/** Shared by `GET /api/events/slug/:slug` and the `/e/[slug]` landing page's server component —
 *  one composition of event + venue + speakers, so the API and the SSR'd page can never drift.
 *  The page calls this in-process (no self-HTTP-fetch) the same way any Next.js App Router page
 *  built on a service layer does; it's the same production data path, not a bypass of it.
 *
 * Wrapped in React's `cache()` so `generateMetadata` and the page component — which both need
 * this — hit DynamoDB once per request, not twice. */
export const getPublicEventBySlug = cache(async (slug: string): Promise<PublicEventLookup> => {
  const event = await getEventService().getEventBySlug(slug);
  if (!event) return { status: "not_found" };
  if (event.status === EVENT_STATUS.CANCELLED) return { status: "cancelled" };

  const [venue, speakers] = await Promise.all([
    event.venueId ? getVenueService().getById(event.venueId) : Promise.resolve(null),
    getEventRepository().listSpeakers(event.id),
  ]);

  return { status: "found", event: buildEventDetail(event, venue, speakers) };
});
