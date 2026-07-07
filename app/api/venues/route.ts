import type { NextRequest } from "next/server";
import { getVenueService } from "@/lib/services";
import { successResponse, parseJsonBody, requireAuth, logRequest, handleApiError } from "@/lib/api";
import { requirePermission } from "@/lib/api/middleware/permission";
import { createVenueSchema } from "@/lib/validation";
import { PERMISSION } from "@/lib/auth/permissions";

export async function GET(request: NextRequest) {
  logRequest(request);
  try {
    await requireAuth(request);
    const cursor = request.nextUrl.searchParams.get("cursor") ?? undefined;
    const limitParam = request.nextUrl.searchParams.get("limit");
    const result = await getVenueService().list({ cursor, limit: limitParam ? Number(limitParam) : undefined });
    return successResponse({ venues: result.items }, { meta: { nextCursor: result.nextCursor } });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  logRequest(request);
  try {
    await requirePermission(request, PERMISSION.MANAGE_EVENTS);
    const input = await parseJsonBody(request, createVenueSchema);
    const venue = await getVenueService().create(input);
    return successResponse(venue, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
