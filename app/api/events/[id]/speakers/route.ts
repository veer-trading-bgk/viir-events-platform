import type { NextRequest } from "next/server";
import { getEventRepository } from "@/lib/db/repositories";
import { successResponse, requireAuth, logRequest, handleApiError } from "@/lib/api";

interface RouteParams {
  params: { id: string };
}

/** GET /api/events/:id/speakers — the speakers currently assigned to this event, via the
 *  `EventRepository.listSpeakers` query already built in Milestone 3 (a `Query` on the event's
 *  own partition, `SK begins_with "SPEAKER#"` — no new access pattern). Added in Milestone 5:
 *  the edit-event screen needs to display current speakers and nothing exposed this before. */
export async function GET(request: NextRequest, { params }: RouteParams) {
  logRequest(request, { eventId: params.id });
  try {
    await requireAuth(request);
    const speakers = await getEventRepository().listSpeakers(params.id);
    return successResponse({ speakers });
  } catch (error) {
    return handleApiError(error);
  }
}
