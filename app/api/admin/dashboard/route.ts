import type { NextRequest } from "next/server";
import { getDashboardService } from "@/lib/services";
import { successResponse, requireAuth, logRequest, handleApiError } from "@/lib/api";

/** GET /api/admin/dashboard — the Dashboard home screen's one data call. Any authenticated
 *  admin can view it; the numbers themselves are already role-appropriate (nothing here is
 *  restricted-visibility data). */
export async function GET(request: NextRequest) {
  logRequest(request);
  try {
    await requireAuth(request);
    const summary = await getDashboardService().getSummary();
    return successResponse(summary);
  } catch (error) {
    return handleApiError(error);
  }
}
