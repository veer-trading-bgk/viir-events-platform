import type { NextRequest } from "next/server";
import { getEventService } from "@/lib/services";
import { successResponse, parseJsonBody, parseQueryParams, requireAuth, logRequest, handleApiError } from "@/lib/api";
import { createEventSchema, listEventsQuerySchema } from "@/lib/validation";
import { USER_ROLES } from "@/constants/roles";
import type { EventStatus } from "@/constants/event";

/**
 * GET /api/events — public listing. Cursor-paginated (`cursor`/`limit`), not `page`/`limit`/
 * `total` — see types/common.ts's note on `CursorPaginationParams` for why docs/API_SPEC.md's
 * originally-documented convention doesn't apply to a DynamoDB-query-backed endpoint.
 */
export async function GET(request: NextRequest) {
  logRequest(request);
  try {
    const query = parseQueryParams(request.nextUrl.searchParams, listEventsQuerySchema);
    const result = await getEventService().listEvents(query.status as EventStatus, {
      cursor: query.cursor,
      limit: query.limit,
    });
    return successResponse({ events: result.items }, { meta: { nextCursor: result.nextCursor } });
  } catch (error) {
    return handleApiError(error);
  }
}

/**
 * POST /api/events — admin, creates a Draft event.
 *
 * `requireAuth` is Milestone 1's fail-closed placeholder (lib/api/middleware/auth.ts): it
 * always throws 401 until Milestone 1 (Critical Security) implements real session
 * verification. This route is correctly wired for that future state — it is not, itself, an
 * implementation of authentication.
 */
export async function POST(request: NextRequest) {
  logRequest(request);
  try {
    const auth = await requireAuth(request, USER_ROLES.EVENT_MANAGER);
    const input = await parseJsonBody(request, createEventSchema);
    const event = await getEventService().createEvent(input, auth.adminUserId);
    return successResponse(event, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
