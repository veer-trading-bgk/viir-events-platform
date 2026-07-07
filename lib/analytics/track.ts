"use client";

import { sendGAEvent, sendGTMEvent } from "@next/third-parties/google";
import { logger } from "@/lib/logger";
import { metaPixelEventFor } from "./meta-pixel-map";
import { ANALYTICS_EVENT, type AnalyticsEventName } from "./events";
import type { MetaCapiEventName } from "./meta-capi-server";

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
  }
}

export interface TrackOptions {
  /** Arbitrary event parameters — forwarded to both GA4 (`sendGAEvent`) and GTM's dataLayer. */
  params?: Record<string, unknown>;
  /** Shared with the server-side CAPI call for the same logical occurrence, so Meta can
   *  deduplicate the browser Pixel event against its CAPI mirror. Required for any event that
   *  also fires server-side (see `mirrorToCapi`). */
  eventId?: string;
}

/** Reads a plain (non-JSON) first-party cookie value — exported for callers (e.g. the
 *  registration form) that need Meta's own `_fbp`/`_fbc` cookies, which are a different concern
 *  from this platform's own `_attribution_first`/`_attribution_last` cookies (see
 *  lib/analytics/attribution.ts). */
export function readCookie(name: string): string | undefined {
  if (typeof document === "undefined") return undefined;
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : undefined;
}

/**
 * The single entry point for all client-side analytics (Milestone 7 — "No direct analytics
 * calls inside React components. All tracking must go through the analytics layer.").
 * Components call `track(...)`; they never call `gtag`, `fbq`, or `window.dataLayer.push`
 * directly. Dispatches to:
 *  - GTM's `dataLayer` (so a GTM container can route this event to any tag configured there)
 *  - GA4 directly (via `@next/third-parties`'s `sendGAEvent`/`sendGTMEvent` — belt-and-braces so
 *    GA4 tracking works even before/without a GTM tag being configured for it)
 *  - Meta Pixel, for the subset of events with a standard-event mapping (see meta-pixel-map.ts)
 *
 * Every dispatch is wrapped so a failure in one channel (e.g. an ad-blocker killing `fbq`) never
 * throws into the calling component — failures are logged as `analytics_dispatch_failed`
 * (the "failed analytics events" case from Milestone 7's Error Monitoring requirement).
 */
export function track(eventName: AnalyticsEventName, options: TrackOptions = {}): void {
  const { params, eventId } = options;

  try {
    sendGTMEvent({ event: eventName, ...params });
  } catch (error) {
    reportAnalyticsFailure(eventName, "gtm", error);
  }

  // `<GoogleAnalytics>` (mounted in AnalyticsProvider) already auto-sends GA4's own `page_view`
  // on every route change — sending it again here would double-count pageviews in GA4 reports.
  // GTM still gets it above, for any container tag that wants to key off it.
  if (eventName !== ANALYTICS_EVENT.PAGE_VIEW) {
    try {
      sendGAEvent("event", eventName, params ?? {});
    } catch (error) {
      reportAnalyticsFailure(eventName, "ga4", error);
    }
  }

  const metaEventName = metaPixelEventFor(eventName);
  if (metaEventName && typeof window !== "undefined" && typeof window.fbq === "function") {
    try {
      window.fbq("track", metaEventName, params ?? {}, eventId ? { eventID: eventId } : undefined);
    } catch (error) {
      reportAnalyticsFailure(eventName, "meta_pixel", error);
    }
  }
}

/** Mirrors a conversion-relevant event to Meta's server-side Conversions API (Milestone 7 —
 *  "Meta Conversions API... Event deduplication, Event ID support"). Fire-and-forget: a CAPI
 *  failure is logged server-side (see app/api/meta-capi/route.ts) and must never block the
 *  calling component's own flow (e.g. the redirect to the Thank You page). */
export function mirrorToCapi(
  eventName: MetaCapiEventName,
  eventId: string,
  userData: { phone?: string; email?: string; name?: string; city?: string }
): void {
  fetch("/api/meta-capi", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      eventName,
      eventId,
      ...userData,
      fbp: readCookie("_fbp"),
      fbc: readCookie("_fbc"),
      clientUserAgent: typeof navigator !== "undefined" ? navigator.userAgent : undefined,
      sourceUrl: typeof window !== "undefined" ? window.location.href : undefined,
    }),
  }).catch((error) => reportAnalyticsFailure(eventName, "meta_capi", error));
}

/** Reports an uncaught JS error or unhandled promise rejection (Milestone 7's Error Monitoring
 *  requirement — "JavaScript errors") as a GA4 `exception` event, via the same dispatch path as
 *  every other tracked event. See components/analytics/analytics-provider.tsx for the global
 *  `window.onerror`/`unhandledrejection` listeners that call this. */
export function reportJsError(message: string, stack?: string): void {
  logger.error("client_js_error", { message, stack });
  try {
    sendGAEvent("event", "exception", { description: stack ? `${message}\n${stack}` : message, fatal: false });
  } catch {
    // Nothing further to do if GA4 itself isn't available to report to.
  }
}

/** Reports a failed API call (Milestone 7's Error Monitoring requirement — "API failures") from
 *  a client component, without that component needing to know anything about GA4/GTM directly. */
export function reportApiError(endpoint: string, status: number | null, message: string): void {
  logger.warn("client_api_error", { endpoint, status, message });
  try {
    sendGAEvent("event", "exception", { description: `api_error:${endpoint}:${status ?? "network"}:${message}`, fatal: false });
  } catch {
    // Nothing further to do if GA4 itself isn't available to report to.
  }
}

/** Reports a failed analytics dispatch as a GA4 `exception` event (GA4's own standard schema for
 *  this — see docs/ANALYTICS.md's Error Monitoring section) in addition to a structured
 *  `console`/logger entry, so failures are visible even without opening devtools. Never throws. */
function reportAnalyticsFailure(eventName: string, channel: string, error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  logger.warn("analytics_dispatch_failed", { eventName, channel, message });
  try {
    sendGAEvent("event", "exception", {
      description: `analytics_dispatch_failed:${channel}:${eventName}:${message}`,
      fatal: false,
    });
  } catch {
    // If even the failure-reporting call fails (e.g. GA4 not loaded at all), there is nothing
    // further to do — swallow rather than throw into the calling component.
  }
}
