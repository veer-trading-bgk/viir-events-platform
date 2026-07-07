import { AppError } from "./app-error";

export function isAppError(error: unknown): error is AppError {
  return error instanceof AppError;
}

/** Never throws — always returns a displayable string, even for a non-Error thrown value. */
export function getErrorMessage(error: unknown): string {
  if (isAppError(error)) return error.message;
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  return "An unexpected error occurred";
}
