import { ANALYTICS_EVENT, type AnalyticsEventName } from "./events";

/**
 * Maps this platform's internal event names onto Meta's own standard-event vocabulary. Meta's
 * naming (PascalCase, a fixed small set of standard events) is a different convention from
 * GA4's (snake_case, open vocabulary) — this is the one place that difference is bridged, so
 * every other call site only ever deals in `AnalyticsEventName`.
 *
 * Only conversion-relevant events get a Meta mapping. `duplicate_registration`,
 * `registration_failed`, `calendar_download`, `ebook_download`, and `outbound_click` have no
 * Meta standard-event equivalent and are intentionally GA4/GTM-only — inventing custom Meta
 * events for internal failure/utility states isn't standard practice and wasn't requested.
 */
export const META_PIXEL_EVENT_MAP: Partial<Record<AnalyticsEventName, string>> = {
  [ANALYTICS_EVENT.VIEW_EVENT]: "ViewContent",
  [ANALYTICS_EVENT.BEGIN_REGISTRATION]: "Lead",
  [ANALYTICS_EVENT.REGISTRATION_SUCCESS]: "CompleteRegistration",
};

export function metaPixelEventFor(eventName: AnalyticsEventName): string | undefined {
  return META_PIXEL_EVENT_MAP[eventName];
}
