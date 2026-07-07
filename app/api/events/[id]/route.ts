import type { NextRequest } from "next/server";
import { getEventService } from "@/lib/services";
import { successResponse, parseJsonBody, requireAuth, logRequest, handleApiError } from "@/lib/api";
import { updateEventSchema } from "@/lib/validation";
import { USER_ROLES } from "@/constants/roles";
import { ApiError } from "@/lib/errors";

interface RouteParams {
  params: { id: string };
}

/**
 * GET /api/events/:id — admin, fetch a single event by its internal ID (as opposed to
 * `GET /api/events/slug/:slug`, which is the public lookup). Added in Milestone 5 — the Admin
 * Dashboard's edit-event screen needs this and it did not exist before; it uses the same
 * `EventService.getEventById` the repository layer already exposed, not a new access pattern.
 */
export async function GET(request: NextRequest, { params }: RouteParams) {
  logRequest(request, { eventId: params.id });
  try {
    await requireAuth(request);
    const event = await getEventService().getEventById(params.id);
    if (!event) {
      throw ApiError.notFound("Event not found");
    }
    return successResponse(event);
  } catch (error) {
    return handleApiError(error);
  }
}

/** PUT /api/events/:id — admin, full or partial update (including publish/cancel via
 *  `status`). See app/api/events/route.ts's note on `requireAuth`. */
export async function PUT(request: NextRequest, { params }: RouteParams) {
  logRequest(request, { eventId: params.id });
  try {
    await requireAuth(request, USER_ROLES.EVENT_MANAGER);
    const input = await parseJsonBody(request, updateEventSchema);
    const event = await getEventService().updateEvent(params.id, input);
    return successResponse(event);
  } catch (error) {
    return handleApiError(error);
  }
}

/** DELETE /api/events/:id — admin, soft delete (`status: "cancelled"`) per
 *  docs/DATABASE_SCHEMA.md's original design decision, preserved in the DynamoDB design. */
export async function DELETE(request: NextRequest, { params }: RouteParams) {
  logRequest(request, { eventId: params.id });
  try {
    await requireAuth(request, USER_ROLES.EVENT_MANAGER);
    const event = await getEventService().cancelEvent(params.id);
    return successResponse({ id: event.id, status: event.status });
  } catch (error) {
    return handleApiError(error);
  }
}
