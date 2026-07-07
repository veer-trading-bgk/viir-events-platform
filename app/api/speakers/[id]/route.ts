import type { NextRequest } from "next/server";
import { getSpeakerService } from "@/lib/services";
import { successResponse, parseJsonBody, requireAuth, logRequest, handleApiError } from "@/lib/api";
import { requirePermission } from "@/lib/api/middleware/permission";
import { updateSpeakerSchema } from "@/lib/validation";
import { PERMISSION } from "@/lib/auth/permissions";
import { ApiError } from "@/lib/errors";

interface RouteParams {
  params: { id: string };
}

export async function GET(request: NextRequest, { params }: RouteParams) {
  logRequest(request, { speakerId: params.id });
  try {
    await requireAuth(request);
    const speaker = await getSpeakerService().getById(params.id);
    if (!speaker) throw ApiError.notFound("Speaker not found");
    return successResponse(speaker);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(request: NextRequest, { params }: RouteParams) {
  logRequest(request, { speakerId: params.id });
  try {
    await requirePermission(request, PERMISSION.MANAGE_EVENTS);
    const input = await parseJsonBody(request, updateSpeakerSchema);
    const speaker = await getSpeakerService().update(params.id, input);
    return successResponse(speaker);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  logRequest(request, { speakerId: params.id });
  try {
    await requirePermission(request, PERMISSION.MANAGE_EVENTS);
    await getSpeakerService().delete(params.id);
    return successResponse({ id: params.id, deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
