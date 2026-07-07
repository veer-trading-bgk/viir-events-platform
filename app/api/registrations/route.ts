import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { getRegistrationService } from "@/lib/services";
import { successResponse, parseQueryParams, logRequest, handleApiError, applySecurityHeaders } from "@/lib/api";
import { requirePermission } from "@/lib/api/middleware/permission";
import { listRegistrationsQuerySchema } from "@/lib/validation";
import { PERMISSION } from "@/lib/auth/permissions";

/**
 * GET /api/registrations — admin, per-event registration list/export (see
 * lib/validation/registration.schema.ts's `listRegistrationsQuerySchema` for why `eventId` is
 * mandatory). `format=csv` streams a CSV file instead of the standard JSON envelope.
 */
export async function GET(request: NextRequest) {
  logRequest(request);
  try {
    await requirePermission(request, PERMISSION.VIEW_REGISTRATIONS);
    const query = parseQueryParams(request.nextUrl.searchParams, listRegistrationsQuerySchema);

    if (query.format === "csv") {
      const csv = await getRegistrationService().exportCsvForEvent(query.eventId);
      return applySecurityHeaders(
        new NextResponse(csv, {
          status: 200,
          headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": `attachment; filename="registrations-${query.eventId}.csv"`,
          },
        })
      );
    }

    const result = await getRegistrationService().listForEvent(query.eventId, {
      cursor: query.cursor,
      limit: query.limit,
    });
    return successResponse({ registrations: result.items }, { meta: { nextCursor: result.nextCursor } });
  } catch (error) {
    return handleApiError(error);
  }
}
