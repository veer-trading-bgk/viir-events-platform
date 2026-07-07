import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { getPublicEventBySlug } from "@/lib/get-public-event";
import { buildEventIcs } from "@/lib/calendar";
import { slugify } from "@/lib/slug";
import { errorResponse, applySecurityHeaders } from "@/lib/api";
import { ERROR_CODES, HTTP_STATUS } from "@/constants/api";

interface RouteParams {
  params: { slug: string };
}

/** GET /api/calendar/:slug.ics — public. Returns a standard `.ics` file for the Thank You
 *  page's "Add to Calendar" action, built from the same public event data as the landing page
 *  (no registration lookup needed — the file isn't attendee-specific). Raw `NextResponse` with
 *  calendar content-type/disposition headers, the same pattern the CSV export (Milestone 5)
 *  uses for a non-JSON-envelope response. */
export async function GET(request: NextRequest, { params }: RouteParams) {
  const lookup = await getPublicEventBySlug(params.slug);
  if (lookup.status !== "found") {
    return errorResponse(ERROR_CODES.NOT_FOUND, "Event not found", HTTP_STATUS.NOT_FOUND);
  }

  const { event } = lookup;
  const location = event.venue
    ? event.venue.type === "online"
      ? (event.venue.platform ?? "Online")
      : [event.venue.name, event.venue.addressLine].filter(Boolean).join(", ")
    : "";

  const ics = buildEventIcs({
    uid: `${event.id}@viirtrading.com`,
    title: event.title,
    description: event.shortDescription ?? event.title,
    location,
    startsAt: event.startsAt,
    endsAt: event.endsAt,
  });

  return applySecurityHeaders(
    new NextResponse(ics, {
      status: 200,
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": `attachment; filename="${slugify(event.title)}.ics"`,
      },
    })
  );
}
