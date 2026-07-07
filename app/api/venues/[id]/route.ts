import type { NextRequest } from "next/server";
import { getVenueService } from "@/lib/services";
import { successResponse, parseJsonBody, requireAuth, logRequest, handleApiError } from "@/lib/api";
import { requirePermission } from "@/lib/api/middleware/permission";
import { updateVenueSchema } from "@/lib/validation";
import { PERMISSION } from "@/lib/auth/permissions";
import { ApiError } from "@/lib/errors";

interface RouteParams {
  params: { id: string };
}

export async function GET(request: NextRequest, { params }: RouteParams) {
  logRequest(request, { venueId: params.id });
  try {
    await requireAuth(request);
    const venue = await getVenueService().getById(params.id);
    if (!venue) throw ApiError.notFound("Venue not found");
    return successResponse(venue);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(request: NextRequest, { params }: RouteParams) {
  logRequest(request, { venueId: params.id });
  try {
    await requirePermission(request, PERMISSION.MANAGE_EVENTS);
    const input = await parseJsonBody(request, updateVenueSchema);
    const venue = await getVenueService().update(params.id, input);
    return successResponse(venue);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  logRequest(request, { venueId: params.id });
  try {
    await requirePermission(request, PERMISSION.MANAGE_EVENTS);
    await getVenueService().delete(params.id);
    return successResponse({ id: params.id, deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
