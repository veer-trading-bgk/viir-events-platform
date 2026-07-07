import type { NextRequest } from "next/server";
import { getAdminUserRepository } from "@/lib/db/repositories";
import { successResponse, requireAuth, logRequest, handleApiError } from "@/lib/api";
import { ApiError } from "@/lib/errors";

/** GET /api/admin/me — the authenticated admin's own profile. Any valid session is enough
 *  (no minimum role beyond "is a logged-in admin at all") — a future admin UI's bootstrap call. */
export async function GET(request: NextRequest) {
  logRequest(request);
  try {
    const auth = await requireAuth(request);
    const admin = await getAdminUserRepository().getById(auth.adminUserId);
    if (!admin) {
      throw ApiError.notFound("Admin account not found");
    }
    return successResponse(admin);
  } catch (error) {
    return handleApiError(error);
  }
}
