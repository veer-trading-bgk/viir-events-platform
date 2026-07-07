import { ERROR_CODES, HTTP_STATUS } from "@/constants/api";
import { getErrorMessage, isAppError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { errorResponse } from "../response";

/**
 * Converts any thrown value into the API's standard error envelope. Route handlers (added
 * from Milestone 2 onward) wrap their body in a try/catch and call this in the `catch` block,
 * so every endpoint produces the same error shape regardless of what failed.
 */
export function handleApiError(error: unknown) {
  if (isAppError(error)) {
    return errorResponse(error.code, error.message, error.statusCode);
  }

  logger.error("unhandled_api_error", { message: getErrorMessage(error) });
  return errorResponse(
    ERROR_CODES.INTERNAL_ERROR,
    "An unexpected error occurred",
    HTTP_STATUS.INTERNAL_SERVER_ERROR
  );
}
