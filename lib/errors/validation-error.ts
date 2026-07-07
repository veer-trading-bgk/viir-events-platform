import { ERROR_CODES, HTTP_STATUS } from "@/constants/api";
import { AppError } from "./app-error";

export interface FieldIssue {
  path: string;
  message: string;
}

/** Thrown by `lib/api/request-validation.ts` when a request body fails its zod schema. */
export class ValidationError extends AppError {
  public readonly issues: FieldIssue[];

  constructor(issues: FieldIssue[], message = "Validation failed") {
    super({ code: ERROR_CODES.VALIDATION_ERROR, message, statusCode: HTTP_STATUS.BAD_REQUEST });
    this.name = "ValidationError";
    this.issues = issues;
  }
}
