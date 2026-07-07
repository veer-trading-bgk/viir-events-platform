import type { NextRequest } from "next/server";
import { getCampaignService } from "@/lib/services";
import { successResponse, parseJsonBody, requireAuth, logRequest, handleApiError } from "@/lib/api";
import { requirePermission } from "@/lib/api/middleware/permission";
import { updateCampaignSchema } from "@/lib/validation";
import { PERMISSION } from "@/lib/auth/permissions";
import { ApiError } from "@/lib/errors";

interface RouteParams {
  params: { id: string };
}

export async function GET(request: NextRequest, { params }: RouteParams) {
  logRequest(request, { campaignId: params.id });
  try {
    await requireAuth(request);
    const campaign = await getCampaignService().getById(params.id);
    if (!campaign) throw ApiError.notFound("Campaign not found");
    return successResponse(campaign);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(request: NextRequest, { params }: RouteParams) {
  logRequest(request, { campaignId: params.id });
  try {
    await requirePermission(request, PERMISSION.MANAGE_EVENTS);
    const input = await parseJsonBody(request, updateCampaignSchema);
    const campaign = await getCampaignService().update(params.id, input);
    return successResponse(campaign);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  logRequest(request, { campaignId: params.id });
  try {
    await requirePermission(request, PERMISSION.MANAGE_EVENTS);
    await getCampaignService().delete(params.id);
    return successResponse({ id: params.id, deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
