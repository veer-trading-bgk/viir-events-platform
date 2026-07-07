/**
 * The canonical list of every event this platform tracks (Milestone 7). Naming follows GA4's
 * own convention (snake_case, verb-first for actions) — see docs/ANALYTICS.md's "Event naming
 * conventions" section. Every call site fires one of these through `lib/analytics/track.ts`;
 * nothing calls `gtag`/`fbq`/`dataLayer.push` directly (see that module's docstring).
 */
export const ANALYTICS_EVENT = {
  /** Fired once per page navigation (Milestone 7 — distinct from GA4's own automatic
   *  `page_view`, which `@next/third-parties`'s `<GoogleAnalytics>` already sends on route
   *  change; this one also mirrors to GTM's dataLayer and is the one thing every page reliably
   *  fires, useful as a heartbeat for the "failed analytics events" check in error monitoring). */
  PAGE_VIEW: "page_view",
  /** An event landing page (`/e/[slug]`) rendered with real event data. */
  VIEW_EVENT: "view_event",
  /** The visitor started filling in the registration form (first field interaction). */
  BEGIN_REGISTRATION: "begin_registration",
  /** `POST /api/register` returned success with `isNew: true`. */
  REGISTRATION_SUCCESS: "registration_success",
  /** `POST /api/register` returned success with `isNew: false` (idempotent replay — the same
   *  visitor/browser submitted twice). Distinct from `registration_failed`: this is not an
   *  error, it's a successful no-op. */
  DUPLICATE_REGISTRATION: "duplicate_registration",
  /** `POST /api/register` returned an error (validation, capacity, closed event, etc.). */
  REGISTRATION_FAILED: "registration_failed",
  /** The visitor downloaded the `.ics` calendar file from the Thank You page. */
  CALENDAR_DOWNLOAD: "calendar_download",
  /** Reserved for when an event has a configured e-book/resource download (see Milestone 6's
   *  note that no such field exists yet on Event/SiteSettings) — wired into the tracking layer
   *  now so nothing else needs to change when that field is added. */
  EBOOK_DOWNLOAD: "ebook_download",
  /** A link to an external destination (social profile, WhatsApp channel, venue map, etc.). */
  OUTBOUND_CLICK: "outbound_click",
} as const;

export type AnalyticsEventName = (typeof ANALYTICS_EVENT)[keyof typeof ANALYTICS_EVENT];
