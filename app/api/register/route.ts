import type { NextRequest } from "next/server";
import { getRegistrationService } from "@/lib/services";
import { successResponse, parseJsonBody, logRequest, handleApiError, getClientIp } from "@/lib/api";
import { createRegistrationSchema } from "@/lib/validation";
import { HTTP_STATUS } from "@/constants/api";

/**
 * POST /api/register — the single business-critical endpoint on the platform.
 *
 * Direct server submission: the client posts here straight from the registration form's
 * `onSubmit`, and this response IS the confirmation. This replaces V1's `localStorage`-relay
 * pattern (form writes to `localStorage`, hard-navigates to `/thank-you`, which then makes the
 * real network calls) — see the prior CTO Audit for exactly why that pattern silently lost
 * registrations on a closed tab, blocked storage, or a network drop mid-redirect. Nothing here
 * depends on the visitor's browser surviving past this one request.
 */
export async function POST(request: NextRequest) {
  logRequest(request);
  try {
    const input = await parseJsonBody(request, createRegistrationSchema);
    const ipAddress = getClientIp(request);

    const result = await getRegistrationService().register(input, { ipAddress });

    return successResponse(result.confirmation, {
      status: result.isNew ? HTTP_STATUS.CREATED : HTTP_STATUS.OK,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
