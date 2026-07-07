import type { NextRequest } from "next/server";
import { getSettingsService } from "@/lib/services";
import { successResponse, parseJsonBody, logRequest, handleApiError } from "@/lib/api";
import { requirePermission } from "@/lib/api/middleware/permission";
import { updateSettingsSchema } from "@/lib/validation";
import { PERMISSION } from "@/lib/auth/permissions";

/** GET/PUT /api/settings — super_admin only (`MANAGE_SETTINGS`), per docs/API_SPEC.md. */
export async function GET(request: NextRequest) {
  logRequest(request);
  try {
    await requirePermission(request, PERMISSION.MANAGE_SETTINGS);
    const settings = await getSettingsService().getOrInitializeSettings();
    return successResponse(settings);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(request: NextRequest) {
  logRequest(request);
  try {
    const auth = await requirePermission(request, PERMISSION.MANAGE_SETTINGS);
    const input = await parseJsonBody(request, updateSettingsSchema);
    const settings = await getSettingsService().updateSettings(input, auth.adminUserId);
    return successResponse(settings);
  } catch (error) {
    return handleApiError(error);
  }
}
