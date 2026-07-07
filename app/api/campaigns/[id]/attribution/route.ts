import type { NextRequest } from "next/server";
import { getCampaignService } from "@/lib/services";
import { successResponse, logRequest, handleApiError } from "@/lib/api";
import { requirePermission } from "@/lib/api/middleware/permission";
import { PERMISSION } from "@/lib/auth/permissions";

interface RouteParams {
  params: { id: string };
}

/** GET /api/campaigns/:id/attribution — registrations attributed to this campaign, via the
 *  existing GSI2 `CAMPAIGN#<id>` query (docs/DYNAMODB_SCHEMA.md) — "Display attribution data
 *  from the existing backend," not a new analytics pipeline. */
export async function GET(request: NextRequest, { params }: RouteParams) {
  logRequest(request, { campaignId: params.id });
  try {
    await requirePermission(request, PERMISSION.VIEW_ANALYTICS);
    const cursor = request.nextUrl.searchParams.get("cursor") ?? undefined;
    const limitParam = request.nextUrl.searchParams.get("limit");
    const summary = await getCampaignService().getAttribution(params.id, {
      cursor,
      limit: limitParam ? Number(limitParam) : undefined,
    });
    return successResponse(summary);
  } catch (error) {
    return handleApiError(error);
  }
}
