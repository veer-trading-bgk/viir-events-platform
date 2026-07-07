import type { NextRequest } from "next/server";
import { getRegistrationService } from "@/lib/services";
import { successResponse, logRequest, handleApiError } from "@/lib/api";
import { requirePermission } from "@/lib/api/middleware/permission";
import { PERMISSION } from "@/lib/auth/permissions";
import { ApiError } from "@/lib/errors";

interface RouteParams {
  params: { id: string };
}

/** GET /api/registrations/:id — admin, single registration detail. */
export async function GET(request: NextRequest, { params }: RouteParams) {
  logRequest(request, { registrationId: params.id });
  try {
    await requirePermission(request, PERMISSION.VIEW_REGISTRATIONS);
    const registration = await getRegistrationService().getById(params.id);
    if (!registration) {
      throw ApiError.notFound("Registration not found");
    }
    return successResponse(registration);
  } catch (error) {
    return handleApiError(error);
  }
}
