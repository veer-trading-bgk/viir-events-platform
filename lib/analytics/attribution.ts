"use client";

import type { UtmInput } from "@/types";

const FIRST_TOUCH_COOKIE = "_attribution_first";
const LAST_TOUCH_COOKIE = "_attribution_last";

const FIRST_TOUCH_MAX_AGE_DAYS = 90;
const LAST_TOUCH_MAX_AGE_DAYS = 30;

const UTM_PARAM_KEYS: Array<[keyof UtmInput, string]> = [
  ["utmSource", "utm_source"],
  ["utmMedium", "utm_medium"],
  ["utmCampaign", "utm_campaign"],
  ["utmTerm", "utm_term"],
  ["utmContent", "utm_content"],
  ["fbclid", "fbclid"],
  ["gclid", "gclid"],
];

function readCookie(name: string): string | undefined {
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : undefined;
}

function writeCookie(name: string, value: string, maxAgeDays: number): void {
  const maxAge = maxAgeDays * 24 * 60 * 60;
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${maxAge}; SameSite=Lax`;
}

function readAttribution(cookieName: string): UtmInput | undefined {
  const raw = readCookie(cookieName);
  if (!raw) return undefined;
  try {
    return JSON.parse(raw) as UtmInput;
  } catch {
    return undefined;
  }
}

/** Pure param-extraction, factored out so it's testable with plain `URLSearchParams` (a Node
 *  global) — no `document`/`window` required, unlike the rest of this module. */
export function extractUtmFromSearchParams(params: URLSearchParams): UtmInput {
  const attribution: UtmInput = {};
  for (const [field, param] of UTM_PARAM_KEYS) {
    const value = params.get(param);
    if (value) attribution[field] = value;
  }
  return attribution;
}

export function hasCampaignParams(params: URLSearchParams): boolean {
  return UTM_PARAM_KEYS.some(([, param]) => params.has(param));
}

function captureFromLocation(): UtmInput {
  const attribution = extractUtmFromSearchParams(new URLSearchParams(window.location.search));
  if (document.referrer) attribution.referrerUrl = document.referrer;
  attribution.landingPageUrl = window.location.href;
  return attribution;
}

/**
 * Persists first-touch and last-touch attribution across navigation, refreshes, and return
 * visits (Milestone 7) — the cookies, not React state, are what make this survive a full page
 * reload or a visitor leaving and coming back days later.
 *
 * - **First touch** (`_attribution_first`, 90-day cookie): written once, on this browser's very
 *   first visit to any page, and never overwritten again — even if a later visit carries a
 *   different (or no) campaign. Captures "direct" (all fields empty except referrer/landing
 *   page) if the first visit itself had no UTM params, rather than leaving first-touch
 *   permanently unknown.
 * - **Last touch** (`_attribution_last`, 30-day cookie): overwritten only when the current URL
 *   actually carries new campaign parameters — a plain refresh or an internal navigation with no
 *   UTM params in the URL does not erase the last real campaign touch.
 *
 * Call once per page load (see components/analytics/analytics-provider.tsx).
 */
export function captureAttributionOnLoad(): void {
  if (typeof window === "undefined") return;

  if (!readCookie(FIRST_TOUCH_COOKIE)) {
    writeCookie(FIRST_TOUCH_COOKIE, JSON.stringify(captureFromLocation()), FIRST_TOUCH_MAX_AGE_DAYS);
  }

  const params = new URLSearchParams(window.location.search);
  if (hasCampaignParams(params)) {
    writeCookie(LAST_TOUCH_COOKIE, JSON.stringify(captureFromLocation()), LAST_TOUCH_MAX_AGE_DAYS);
  }
}

export function getFirstTouchAttribution(): UtmInput | undefined {
  return readAttribution(FIRST_TOUCH_COOKIE);
}

/** Falls back to the first-touch snapshot when no last-touch cookie exists yet (e.g. a visitor
 *  who registers on their first visit, before any "new" campaign touch would have overwritten
 *  it) — last touch is never less informative than first touch. */
export function getLastTouchAttribution(): UtmInput | undefined {
  return readAttribution(LAST_TOUCH_COOKIE) ?? getFirstTouchAttribution();
}
