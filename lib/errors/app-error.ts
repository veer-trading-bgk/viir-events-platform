export interface AppErrorOptions {
  code: string;
  message: string;
  statusCode: number;
  cause?: unknown;
}

/**
 * Base class for every application error. Carries a stable `code` (safe to show in an API
 * response and to key UI copy off) and an HTTP `statusCode`, so a thrown error can be turned
 * directly into a response by `lib/api/middleware/error-handler.ts` without re-deriving either.
 */
export class AppError extends Error {
  public readonly code: string;
  public readonly statusCode: number;
  public readonly cause?: unknown;

  constructor(options: AppErrorOptions) {
    super(options.message);
    this.name = "AppError";
    this.code = options.code;
    this.statusCode = options.statusCode;
    this.cause = options.cause;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}
