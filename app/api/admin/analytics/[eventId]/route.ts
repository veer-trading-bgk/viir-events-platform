import type { NextRequest } from "next/server";
import { getAnalyticsService } from "@/lib/services";
import { successResponse, logRequest, handleApiError } from "@/lib/api";
import { requirePermission } from "@/lib/api/middleware/permission";
import { PERMISSION } from "@/lib/auth/permissions";

interface RouteParams {
  params: { eventId: string };
}

/** GET /api/admin/analytics/:eventId — Registrations by Source, UTM Breakdown, Conversion Trend
 *  for one event (Milestone 7 Admin Analytics). Scoped to a single event because DynamoDB's
 *  per-event registration partitioning has no zero-scan way to aggregate these three across
 *  every event at once — see AnalyticsService's docstring and docs/ANALYTICS.md. */
export async function GET(request: NextRequest, { params }: RouteParams) {
  logRequest(request, { eventId: params.eventId });
  try {
    await requirePermission(request, PERMISSION.VIEW_ANALYTICS);
    const breakdown = await getAnalyticsService().getEventAttributionBreakdown(params.eventId);
    return successResponse(breakdown);
  } catch (error) {
    return handleApiError(error);
  }
}
