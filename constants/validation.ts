/**
 * Shared validation constants.
 *
 * The name/city/phone rules below intentionally match the values already proven in
 * production V1 (components/registration-form.tsx) so V2's schemas do not silently change
 * behavior visitors and admins already rely on.
 */

export const VALIDATION = {
  NAME_MIN_LENGTH: 2,
  NAME_MAX_LENGTH: 50,
  CITY_MIN_LENGTH: 2,
  CITY_MAX_LENGTH: 50,
  EMAIL_MIN_LENGTH: 5,
  EMAIL_MAX_LENGTH: 100,
  PHONE_LENGTH: 10,
  PASSWORD_MIN_LENGTH: 12,
  SLUG_MAX_LENGTH: 120,
  TITLE_MIN_LENGTH: 3,
  TITLE_MAX_LENGTH: 200,
  NAME_PATTERN: /^[a-zA-Z\s]*$/,
  PHONE_PATTERN: /^\d{10}$/,
} as const;
