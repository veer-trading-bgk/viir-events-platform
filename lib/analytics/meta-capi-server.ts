import crypto from "crypto";
import { logger } from "@/lib/logger";
import { getServerEnv } from "@/config/env";

/** Meta CAPI (Conversions API) standard event names this platform sends — a small, closed set
 *  matching what the browser Pixel also fires (see lib/analytics/meta-pixel-map.ts), so every
 *  server-side event has a same-named, same-`eventId` browser counterpart for deduplication. */
export type MetaCapiEventName = "Lead" | "CompleteRegistration";

export interface MetaCapiUserDataInput {
  phone?: string;
  email?: string;
  name?: string;
  city?: string;
  fbp?: string;
  fbc?: string;
  clientIp?: string;
  clientUserAgent?: string;
}

function hash(value: string): string {
  return crypto.createHash("sha256").update(value.trim().toLowerCase()).digest("hex");
}

/** Normalizes an Indian mobile number to Meta's expected `<country code><number>` digits-only
 *  form. Matches the exact normalization already proven in production (V1's CAPI integration). */
export function normalizePhoneForCapi(phoneNumber: string): string {
  const digitsOnly = phoneNumber.replace(/\D/g, "");
  if (digitsOnly.startsWith("91") && digitsOnly.length === 12) return digitsOnly;
  if (digitsOnly.length === 10) return `91${digitsOnly}`;
  return digitsOnly;
}

/** Builds Meta's `user_data` object: PII fields (phone/email/name/city) are SHA-256 hashed
 *  per Meta's requirements; click IDs and network metadata (fbp/fbc/IP/user agent) are sent as-is
 *  — Meta explicitly says not to hash these. */
export function buildCapiUserData(input: MetaCapiUserDataInput): Record<string, string> {
  const userData: Record<string, string> = {};

  if (input.phone) userData.ph = hash(normalizePhoneForCapi(input.phone));
  if (input.email) userData.em = hash(input.email);
  if (input.city) userData.ct = hash(input.city.toLowerCase().trim());

  if (input.name) {
    const parts = input.name.trim().split(/\s+/);
    userData.fn = hash(parts[0]);
    if (parts.length > 1) userData.ln = hash(parts.slice(1).join(" "));
  }

  if (input.fbp) userData.fbp = input.fbp;
  if (input.fbc) userData.fbc = input.fbc;
  if (input.clientIp) userData.client_ip_address = input.clientIp;
  if (input.clientUserAgent) userData.client_user_agent = input.clientUserAgent;

  return userData;
}

export interface SendMetaCapiEventInput {
  eventName: MetaCapiEventName;
  /** Shared with the browser Pixel's `eventID` for the same logical occurrence — this, not the
   *  event name/time, is what Meta uses to deduplicate the browser and server copies of the
   *  same event. See docs/ANALYTICS.md's "Deduplication" section. */
  eventId: string;
  userData: MetaCapiUserDataInput;
  sourceUrl: string;
  actionSource?: "website";
}

export interface SendMetaCapiEventResult {
  success: boolean;
  skipped?: "not_configured";
  error?: string;
}

const MAX_ATTEMPTS = 3;
const RETRY_BASE_DELAY_MS = 300;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Retries transient failures (network errors, 5xx) with linear backoff; never retries a 4xx —
 *  a validation/auth error will fail identically on retry, so retrying would only delay the
 *  error being logged. */
async function postWithRetry(url: string, body: unknown): Promise<{ status: number; json: unknown }> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await response.json().catch(() => null);

      if (response.ok) return { status: response.status, json };
      if (response.status < 500 || attempt === MAX_ATTEMPTS) return { status: response.status, json };

      logger.warn("meta_capi_retrying", { attempt, status: response.status });
    } catch (error) {
      lastError = error;
      if (attempt === MAX_ATTEMPTS) throw error;
      logger.warn("meta_capi_retrying", { attempt, reason: error instanceof Error ? error.message : "unknown" });
    }
    await sleep(RETRY_BASE_DELAY_MS * attempt);
  }

  throw lastError;
}

/**
 * Sends one event to Meta's Conversions API. Best-effort by design (the caller — see
 * app/api/meta-capi/route.ts — never lets a CAPI failure block a visitor's registration): every
 * failure is caught, logged with `logger.error` (structured, matching every other server-side
 * failure in this codebase — see lib/logger.ts), and reported back as `{ success: false }`
 * rather than thrown.
 */
export async function sendMetaCapiEvent(input: SendMetaCapiEventInput): Promise<SendMetaCapiEventResult> {
  const env = getServerEnv();
  const pixelId = env.META_PIXEL_ID || "688142610680548";
  const accessToken = env.META_ACCESS_TOKEN;

  if (!accessToken) {
    logger.warn("meta_capi_not_configured", { eventName: input.eventName });
    return { success: false, skipped: "not_configured" };
  }

  const payload: Record<string, unknown> = {
    data: [
      {
        event_name: input.eventName,
        event_time: Math.floor(Date.now() / 1000),
        event_id: input.eventId,
        event_source_url: input.sourceUrl,
        action_source: input.actionSource ?? "website",
        user_data: buildCapiUserData(input.userData),
      },
    ],
  };
  if (env.META_TEST_EVENT_CODE) {
    payload.test_event_code = env.META_TEST_EVENT_CODE;
  }

  try {
    const { status, json } = await postWithRetry(
      `https://graph.facebook.com/v19.0/${pixelId}/events?access_token=${accessToken}`,
      payload
    );

    const responseBody = json as { error?: { message?: string } } | null;
    if (status >= 400 || responseBody?.error) {
      logger.error("meta_capi_failed", {
        eventName: input.eventName,
        eventId: input.eventId,
        status,
        reason: responseBody?.error?.message ?? "unknown",
      });
      return { success: false, error: responseBody?.error?.message ?? `HTTP ${status}` };
    }

    logger.info("meta_capi_success", { eventName: input.eventName, eventId: input.eventId });
    return { success: true };
  } catch (error) {
    logger.error("meta_capi_failed", {
      eventName: input.eventName,
      eventId: input.eventId,
      reason: error instanceof Error ? error.message : "unknown",
    });
    return { success: false, error: error instanceof Error ? error.message : "unknown" };
  }
}
