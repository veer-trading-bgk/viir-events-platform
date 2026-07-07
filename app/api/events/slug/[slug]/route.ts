import type { NextRequest } from "next/server";
import { successResponse, logRequest, handleApiError } from "@/lib/api";
import { getPublicEventBySlug } from "@/lib/get-public-event";
import { ApiError } from "@/lib/errors";

interface RouteParams {
  params: { slug: string };
}

/**
 * GET /api/events/slug/:slug — public event detail, used to render the landing page.
 *
 * Namespaced under `/slug/` rather than `/api/events/:slug` directly — Next.js route handlers
 * cannot have two sibling dynamic segments with different param names (`[id]` and `[slug]`)
 * at the same path level, which is why this lives beside, not inside, `app/api/events/[id]/`.
 * See docs/API_SPEC.md's correction note on this endpoint.
 *
 * Composes the venue (by `venueId`) and assigned speakers (`EventRepository.listSpeakers`,
 * already used by the admin edit screen) alongside the event itself — both already-existing,
 * zero-scan reads. Milestone 6 (Public Landing Page) needs this: rendering "Venue / Online" and
 * "Speaker" from real data with no second, admin-gated request. See docs/API_SPEC.md's note on
 * `EventDetail` — the type has long promised `seatsRemaining`, and the Event item has embedded a
 * venue snapshot since Milestone 3 specifically "so rendering an event page never needs a second
 * read for its venue" (event.model.ts), but nothing before this milestone actually returned
 * either — a gap this closes, not a redesign.
 */
export async function GET(request: NextRequest, { params }: RouteParams) {
  logRequest(request, { slug: params.slug });
  try {
    const lookup = await getPublicEventBySlug(params.slug);
    if (lookup.status === "not_found") {
      throw ApiError.notFound("Event not found");
    }
    if (lookup.status === "cancelled") {
      throw ApiError.gone("This event has been cancelled");
    }
    return successResponse(lookup.event);
  } catch (error) {
    return handleApiError(error);
  }
}
