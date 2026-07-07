import { VALIDATION } from "@/constants/validation";

/**
 * Generic, format-level validation helpers with no knowledge of any business entity. Entity
 * validation (Event, Registration, admin login, Settings) lives in `lib/validation/` as zod
 * schemas, several of which reuse these helpers.
 */

export function isValidEmail(value: string): boolean {
  return (
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) &&
    value.length >= VALIDATION.EMAIL_MIN_LENGTH &&
    value.length <= VALIDATION.EMAIL_MAX_LENGTH
  );
}

export function isValidPhone(value: string): boolean {
  return VALIDATION.PHONE_PATTERN.test(value);
}

export function isValidName(value: string): boolean {
  return (
    value.length >= VALIDATION.NAME_MIN_LENGTH &&
    value.length <= VALIDATION.NAME_MAX_LENGTH &&
    VALIDATION.NAME_PATTERN.test(value)
  );
}

export function isValidUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return Boolean(parsed);
  } catch {
    return false;
  }
}

export function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}
