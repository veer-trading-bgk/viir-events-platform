import { NextRequest, NextResponse } from "next/server";
import { sendMetaCapiEvent, type MetaCapiEventName } from "@/lib/analytics/meta-capi-server";
import { getClientIp } from "@/lib/api";
import { logger } from "@/lib/logger";

const VALID_EVENT_NAMES: MetaCapiEventName[] = ["Lead", "CompleteRegistration"];

/**
 * POST /api/meta-capi — server-side mirror of the browser Meta Pixel event fired from
 * `lib/analytics/track.ts`. Accepts the same `eventId` the browser Pixel used so Meta
 * deduplicates the two copies of the same conversion (see docs/ANALYTICS.md). Best-effort by
 * design: ad-tracking must never block or fail a visitor's registration, so this always returns
 * a 200-family response — failures are logged (`sendMetaCapiEvent` handles that) and reported in
 * the body, not thrown.
 */
export async function POST(req: NextRequest) {
  let payload: {
    eventName?: string;
    eventId?: string;
    phoneNumber?: string;
    userName?: string;
    email?: string;
    city?: string;
    fbp?: string;
    fbc?: string;
    clientUserAgent?: string;
    sourceUrl?: string;
  };

  try {
    payload = await req.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const eventName = VALID_EVENT_NAMES.includes(payload.eventName as MetaCapiEventName)
    ? (payload.eventName as MetaCapiEventName)
    : "CompleteRegistration";

  if (!payload.eventId) {
    return NextResponse.json({ success: false, error: "eventId is required" }, { status: 400 });
  }

  const result = await sendMetaCapiEvent({
    eventName,
    eventId: payload.eventId,
    sourceUrl: payload.sourceUrl || "https://webinar.viirtrading.com",
    userData: {
      phone: payload.phoneNumber,
      email: payload.email,
      name: payload.userName,
      city: payload.city,
      fbp: payload.fbp,
      fbc: payload.fbc,
      clientIp: getClientIp(req) ?? undefined,
      clientUserAgent: payload.clientUserAgent,
    },
  });

  if (!result.success && !result.skipped) {
    logger.error("meta_capi_route_failed", { eventName, eventId: payload.eventId, reason: result.error });
  }

  return NextResponse.json(result);
}
