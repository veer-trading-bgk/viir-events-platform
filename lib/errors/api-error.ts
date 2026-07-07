import { ERROR_CODES, HTTP_STATUS } from "@/constants/api";
import { AppError } from "./app-error";

/**
 * General-purpose API error, with static factories for the outcomes every endpoint in
 * API_SPEC.md needs to be able to produce (401/403/404/409/429/500).
 */
export class ApiError extends AppError {
  constructor(
    message: string,
    statusCode: number = HTTP_STATUS.INTERNAL_SERVER_ERROR,
    code: string = ERROR_CODES.INTERNAL_ERROR
  ) {
    super({ code, message, statusCode });
    this.name = "ApiError";
  }

  static notFound(message = "Resource not found"): ApiError {
    return new ApiError(message, HTTP_STATUS.NOT_FOUND, ERROR_CODES.NOT_FOUND);
  }

  static unauthorized(message = "Authentication required"): ApiError {
    return new ApiError(message, HTTP_STATUS.UNAUTHORIZED, ERROR_CODES.UNAUTHORIZED);
  }

  static forbidden(message = "You do not have permission to perform this action"): ApiError {
    return new ApiError(message, HTTP_STATUS.FORBIDDEN, ERROR_CODES.FORBIDDEN);
  }

  static conflict(message = "Conflicting state"): ApiError {
    return new ApiError(message, HTTP_STATUS.CONFLICT, ERROR_CODES.CONFLICT);
  }

  static gone(message = "This resource is no longer available"): ApiError {
    return new ApiError(message, HTTP_STATUS.GONE, ERROR_CODES.GONE);
  }

  static rateLimited(message = "Too many requests"): ApiError {
    return new ApiError(message, HTTP_STATUS.TOO_MANY_REQUESTS, ERROR_CODES.RATE_LIMITED);
  }
}
