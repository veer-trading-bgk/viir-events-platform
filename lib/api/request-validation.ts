import type { ZodType, ZodTypeDef } from "zod";
import { ValidationError } from "@/lib/errors";

/**
 * `ZodSchema<T>` (an alias for `ZodType<T, ZodTypeDef, T>`) forces the schema's *input* type to
 * equal `T` too — wrong for a schema using `.default()`, where input and output genuinely
 * differ (e.g. an optional `isFree` on input, always-present after parsing). Accepting
 * `ZodType<T, ZodTypeDef, any>` instead lets T be inferred purely from the output type, which
 * is what callers actually receive from `.safeParse()` — discovered in Milestone 3 when
 * `createEventSchema`'s `isFree` default silently downgraded `CreateEventInput.isFree` to
 * `boolean | undefined` everywhere it was consumed.
 */
type ParsableSchema<T> = ZodType<T, ZodTypeDef, any>;

/**
 * Parses and validates a request body against a zod schema in one step, throwing a
 * `ValidationError` (caught by `lib/api/middleware/error-handler.ts`) on either malformed JSON
 * or a failed schema check. The same schemas passed here are reused for client-side form
 * validation (see docs/API_SPEC.md's Conventions: "client validation is a UX convenience,
 * never the security boundary").
 */
export async function parseJsonBody<T>(request: Request, schema: ParsableSchema<T>): Promise<T> {
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    throw new ValidationError([{ path: "body", message: "Request body must be valid JSON" }]);
  }

  const result = schema.safeParse(json);
  if (!result.success) {
    const issues = result.error.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    }));
    throw new ValidationError(issues);
  }

  return result.data;
}

/** Same idea as `parseJsonBody`, for validating parsed query-string params instead of a body. */
export function parseQueryParams<T>(
  searchParams: URLSearchParams,
  schema: ParsableSchema<T>
): T {
  const raw = Object.fromEntries(searchParams.entries());
  const result = schema.safeParse(raw);
  if (!result.success) {
    const issues = result.error.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    }));
    throw new ValidationError(issues, "Invalid query parameters");
  }
  return result.data;
}
