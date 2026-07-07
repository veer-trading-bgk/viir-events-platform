import type { NextRequest } from "next/server";
import { getAnalyticsService } from "@/lib/services";
import { successResponse, logRequest, handleApiError } from "@/lib/api";
import { requirePermission } from "@/lib/api/middleware/permission";
import { PERMISSION } from "@/lib/auth/permissions";

/** GET /api/admin/analytics — Registrations by Event, Top Performing Events, Registrations by
 *  Campaign (Milestone 7 Admin Analytics). `VIEW_ANALYTICS`-gated, same permission the
 *  Dashboard's other data already requires. */
export async function GET(request: NextRequest) {
  logRequest(request);
  try {
    await requirePermission(request, PERMISSION.VIEW_ANALYTICS);
    const overview = await getAnalyticsService().getOverview();
    return successResponse(overview);
  } catch (error) {
    return handleApiError(error);
  }
}
