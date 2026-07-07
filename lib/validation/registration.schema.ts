import { z } from "zod";
import { VALIDATION } from "@/constants/validation";

/**
 * Field rules here (name/city letters-only, 10-digit phone, email bounds) intentionally match
 * what's already validated in production V1 (components/registration-form.tsx) — V2 should not
 * silently change behavior visitors already rely on.
 */

export const registrationUtmSchema = z.object({
  utmSource: z.string().optional(),
  utmMedium: z.string().optional(),
  utmCampaign: z.string().optional(),
  utmTerm: z.string().optional(),
  utmContent: z.string().optional(),
  fbclid: z.string().optional(),
  fbp: z.string().optional(),
  fbc: z.string().optional(),
  gclid: z.string().optional(),
  referrerUrl: z.string().optional(),
  landingPageUrl: z.string().optional(),
});

export const createRegistrationSchema = z.object({
  eventId: z.string().uuid(),
  idempotencyKey: z.string().min(10),
  name: z
    .string()
    .min(VALIDATION.NAME_MIN_LENGTH, `Name must be at least ${VALIDATION.NAME_MIN_LENGTH} characters`)
    .max(VALIDATION.NAME_MAX_LENGTH, `Name must not exceed ${VALIDATION.NAME_MAX_LENGTH} characters`)
    .regex(VALIDATION.NAME_PATTERN, "Name can only contain letters and spaces"),
  email: z
    .string()
    .email("Invalid email address")
    .min(VALIDATION.EMAIL_MIN_LENGTH, `Email must be at least ${VALIDATION.EMAIL_MIN_LENGTH} characters`)
    .max(VALIDATION.EMAIL_MAX_LENGTH, `Email must not exceed ${VALIDATION.EMAIL_MAX_LENGTH} characters`),
  phone: z.string().regex(VALIDATION.PHONE_PATTERN, "Phone number must be exactly 10 digits"),
  city: z
    .string()
    .min(VALIDATION.CITY_MIN_LENGTH, `City must be at least ${VALIDATION.CITY_MIN_LENGTH} characters`)
    .max(VALIDATION.CITY_MAX_LENGTH, `City must not exceed ${VALIDATION.CITY_MAX_LENGTH} characters`)
    .regex(VALIDATION.NAME_PATTERN, "City can only contain letters and spaces")
    .optional(),
  answers: z.record(z.union([z.string(), z.boolean(), z.number()])).optional(),
  /** Last-touch attribution — captured fresh at registration time. */
  utm: registrationUtmSchema.optional(),
  /** First-touch attribution (Milestone 7) — the visitor's very first-visit campaign
   *  parameters, persisted client-side via a long-lived cookie (see lib/analytics/attribution.ts)
   *  and resent on every registration regardless of what the *current* visit's UTM params are. */
  firstTouchUtm: registrationUtmSchema.optional(),
  /** Added in Milestone 3 to satisfy "store campaign values": a structured `Campaign` match is
   *  only meaningful when the client (e.g. a campaign-specific link or QR code) sends it
   *  directly — there is no scan-free way to reverse-derive a `campaignId` from a free-text
   *  `utm.utmCampaign` string, so this is not inferred server-side. */
  campaignId: z.string().uuid().optional(),
});

export type CreateRegistrationInput = z.infer<typeof createRegistrationSchema>;

/** Query params for `GET /api/registrations` (Milestone 5 — Admin Dashboard). `eventId` is
 *  required: registrations are colocated under their event's own DynamoDB partition (see
 *  docs/DYNAMODB_SCHEMA.md), so there is no zero-scan "list every registration" query — the
 *  admin UI always selects an event first. */
export const listRegistrationsQuerySchema = z.object({
  eventId: z.string().uuid(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().positive().max(100).optional(),
  format: z.enum(["json", "csv"]).default("json"),
});

export type ListRegistrationsQuery = z.infer<typeof listRegistrationsQuerySchema>;
