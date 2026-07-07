import type { NextRequest } from "next/server";
import { getSpeakerService } from "@/lib/services";
import { successResponse, parseJsonBody, requireAuth, logRequest, handleApiError } from "@/lib/api";
import { requirePermission } from "@/lib/api/middleware/permission";
import { createSpeakerSchema } from "@/lib/validation";
import { PERMISSION } from "@/lib/auth/permissions";

/** GET /api/speakers — admin, list (any authenticated admin — reference data, not
 *  sensitive). POST — event_manager or above. */
export async function GET(request: NextRequest) {
  logRequest(request);
  try {
    await requireAuth(request);
    const cursor = request.nextUrl.searchParams.get("cursor") ?? undefined;
    const limitParam = request.nextUrl.searchParams.get("limit");
    const result = await getSpeakerService().list({ cursor, limit: limitParam ? Number(limitParam) : undefined });
    return successResponse({ speakers: result.items }, { meta: { nextCursor: result.nextCursor } });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  logRequest(request);
  try {
    await requirePermission(request, PERMISSION.MANAGE_EVENTS);
    const input = await parseJsonBody(request, createSpeakerSchema);
    const speaker = await getSpeakerService().create(input);
    return successResponse(speaker, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
