# Analytics, Tracking & Conversion Attribution — Viir Trading Events Platform (V2)

| | |
|---|---|
| **Document** | ANALYTICS.md |
| **Milestone** | 7 — Analytics, Tracking & Conversion Attribution |
| **Depends on** | `API_SPEC.md` (envelope/auth conventions), `DYNAMODB_SCHEMA.md` (Registration/Campaign access patterns) |

> This is the reference for everything this platform tracks, how it's implemented, and how to
> verify it's working. It does not cover the Admin Dashboard UI itself (see Milestone 5's
> summary) beyond the Analytics-specific screens.

---

## 1. Architecture at a glance

One centralized client-side layer (`lib/analytics/`) is the only thing allowed to call
`gtag`/`fbq`/`window.dataLayer.push` directly. Every React component — the registration form,
the Thank You page, footer/venue/speaker links — calls into that layer instead:

```
component
  └─ track(eventName, { params, eventId })     lib/analytics/track.ts
       ├─ sendGTMEvent(...)                    → GTM dataLayer
       ├─ sendGAEvent(...)                     → GA4 (skipped for page_view; see below)
       └─ window.fbq(...)                      → Meta Pixel (only for mapped events)
  └─ mirrorToCapi(eventName, eventId, userData) → POST /api/meta-capi → Meta Conversions API
```

`AnalyticsProvider` (`components/analytics/analytics-provider.tsx`) mounts `<GoogleAnalytics>`
and `<GoogleTagManager>` (both from `@next/third-parties/google`, the Next.js-recommended
integration) on the public funnel pages only (`/e/[slug]`, `/thank-you`) — never on `/admin/*`.
It also captures first/last-touch attribution on every page load and reports uncaught JS errors.

## 2. GA4 events

Implemented via `@next/third-parties`'s `sendGAEvent`/`<GoogleAnalytics gaId="…">` — the
Next.js-documented current approach, rather than hand-rolled `gtag.js` script tags.

| Event | Fired when | Key params |
|---|---|---|
| `page_view` | Every route change (`AnalyticsProvider`'s pathname/searchParams effect) | `page_path` |
| `view_event` | `/e/[slug]` renders with real event data (`ViewEventTracker`) | `event_id`, `event_title`, `event_type` |
| `begin_registration` | Visitor focuses the first registration form field | `event_id` |
| `registration_success` | `POST /api/register` returns `201` (a genuinely new registration) | `event_id` |
| `duplicate_registration` | `POST /api/register` returns `200` (idempotent replay of the same submission) | `event_id` |
| `registration_failed` | `POST /api/register` errors, or the request itself fails | `event_id`, `reason` (the API's error `code`, or `network_error`) |
| `calendar_download` | Thank You page's `.ics` or "Add to Google Calendar" button | `method` (`ics`/`google`), `event_id` |
| `ebook_download` | Reserved — no Event/Settings field for an e-book resource exists yet (noted since Milestone 6); wired into the event catalog so nothing else changes when one is added |
| `outbound_click` | Any external link (footer socials, venue map, speaker socials) | `destination`, plus `platform` where relevant |
| `exception` | GA4's own standard event, used for error monitoring (§9) | `description`, `fatal: false` |

**Note on `page_view`:** `<GoogleAnalytics>` already sends GA4's own automatic `page_view` on
every route change. `track()` deliberately skips the direct GA4 dispatch for this one event
(still pushing it to GTM) to avoid double-counting pageviews — see the comment in
`lib/analytics/track.ts`.

## 3. Google Tag Manager

`<GoogleTagManager gtmId="…">` (also `@next/third-parties`) loads the container; every `track()`
call also pushes `{ event: <name>, ...params }` onto `window.dataLayer`, so any tag configured
inside the GTM container (additional ad pixels, a future integration, etc.) can trigger off the
same event vocabulary without a code change. GTM and GA4/Meta Pixel are independent — GTM is not
required for GA4/Meta tracking to work; it's the general-purpose container "where appropriate"
per the Milestone 7 brief.

**Recommended GTM variables** (configured in the GTM UI, not in code):

| Variable | Type | Source |
|---|---|---|
| `event_id` / `eventId` | Data Layer Variable | pushed on `registration_success`/`begin_registration` |
| `event_title` / `event_type` | Data Layer Variable | pushed on `view_event` |
| `reason` | Data Layer Variable | pushed on `registration_failed` |
| `method` | Data Layer Variable | pushed on `calendar_download` |
| `destination` / `platform` | Data Layer Variable | pushed on `outbound_click` |

## 4. Meta Pixel

Base snippet (PageView + init) lives in the root layout (`app/layout.tsx`) — unchanged since
before this milestone, initialized once from `NEXT_PUBLIC_META_PIXEL_ID`.

| Meta standard event | Mapped from | Notes |
|---|---|---|
| `PageView` | (automatic, base snippet) | Fires on every page, not just the funnel |
| `ViewContent` | `view_event` | See `lib/analytics/meta-pixel-map.ts` |
| `Lead` | `begin_registration` | |
| `CompleteRegistration` | `registration_success` | Not re-fired for `duplicate_registration` |

Only these four have a Meta mapping — `duplicate_registration`, `registration_failed`,
`calendar_download`, `ebook_download`, and `outbound_click` are GA4/GTM-only. Inventing custom
Meta events for internal failure/utility states isn't standard practice and wasn't requested.

## 5. Meta Conversions API (server-side)

`app/api/meta-capi/route.ts` → `lib/analytics/meta-capi-server.ts`. Mirrors `Lead` and
`CompleteRegistration` server-side for ad-blocker/ITP resilience.

- **Event deduplication:** the browser Pixel and the CAPI call for the same logical occurrence
  share one `event_id` — `lead_<idempotencyKey>` for `Lead`, the real `registrationId` for
  `CompleteRegistration`. Meta dedupes on `(event_name, event_id)`, not `event_time`.
- **User data hashing:** `phone`/`email`/`name`/`city` are SHA-256 hashed (`buildCapiUserData`);
  `fbp`/`fbc`/IP/user-agent are sent as-is — Meta's own requirement, not hashed.
- **Retry handling:** `postWithRetry` retries a network error or `5xx` up to 3 attempts with
  linear backoff; a `4xx` (bad request/auth) is never retried, since it will fail identically.
- **Error logging:** every failure is logged via `logger.error("meta_capi_failed", {...})`
  (structured JSON — see `lib/logger.ts`), and the route itself still returns a 200-family
  response — a CAPI failure must never block or fail a visitor's registration.
- **Configuration:** `META_ACCESS_TOKEN` (server-only secret), `META_PIXEL_ID`,
  `META_TEST_EVENT_CODE` (optional, for Meta's Test Events tool). If `META_ACCESS_TOKEN` isn't
  set, calls are skipped (`{ success: false, skipped: "not_configured" }`), not treated as errors.

## 6. Event naming conventions

- **This platform's own catalog** (`lib/analytics/events.ts`, `ANALYTICS_EVENT`): `snake_case`,
  matching GA4's convention. This is the vocabulary every component uses — never a raw string.
- **Meta standard events**: Meta's own fixed `PascalCase` vocabulary (`PageView`, `ViewContent`,
  `Lead`, `CompleteRegistration`) — bridged via `meta-pixel-map.ts`, never used directly outside
  the analytics layer.
- **Event params**: `snake_case`, matching GA4 convention (`event_id`, not `eventId`) in
  everything sent to `sendGAEvent`/`sendGTMEvent`. Internal TypeScript identifiers stay
  `camelCase` as usual; only the wire-format event params use `snake_case`.

## 7. UTM flow & attribution model

**Capture (client, `lib/analytics/attribution.ts`):**
- `_attribution_first` (90-day cookie) — written once, on this browser's very first page load,
  and never overwritten again. Always has a value (falls back to "direct" — all fields empty,
  referrer/landing page only — rather than staying unset if the first visit had no campaign
  params).
- `_attribution_last` (30-day cookie) — overwritten only when the current URL actually carries
  `utm_*`/`fbclid`/`gclid` params. A plain refresh or an internal link click with no campaign
  params in the URL does not erase the last real campaign touch. Supports direct visits,
  refreshes, and return visits (Milestone 7 §7) because it's cookie-backed, not React state.

**Persistence (server, per registration):** every `Registration` stores two independent
attribution snapshots:
- `utm` — **last touch**: `getLastTouchAttribution()`'s value at the moment of submission.
- `firstTouchUtm` — **first touch**: `getFirstTouchAttribution()`'s value, unchanged from the
  visitor's very first visit even if they registered days later via a different link.

Both are optional on `POST /api/register` (`utm`/`firstTouchUtm`, see
`lib/validation/registration.schema.ts`) and embedded directly on the Registration's DynamoDB
item (`lib/db/models/registration.model.ts`) — additive attributes, no key/GSI change. Visible
via the registration detail API/UI (`components/admin/registration-detail-dialog.tsx`) and in
the CSV export's `utm_source`/`utm_medium`/`utm_campaign` columns (last-touch only — that's what
reconciles against ad-platform campaign reports; first-touch stays available via the detail view
for anyone doing deeper analysis).

**Aggregation (Admin Analytics):** DynamoDB's per-event registration partitioning has no
zero-scan way to group by an unbounded dimension (a UTM source value) across every event at
once. So:
- **Registrations by Event**, **Top Performing Events** — cross-event, free (reuses each
  event's existing `registrationCount` counter).
- **Registrations by Campaign** — cross-event, a small bounded fan-out (Campaign is bounded
  reference data — tens, not thousands — so listing every campaign and paginating each one's
  registrations to completion is cheap).
- **Registrations by Source**, **UTM Breakdown**, **Conversion Trend** — deliberately scoped to
  **one event at a time** (`GET /api/admin/analytics/:eventId`), fully paginating that event's
  own registrations (bounded — the same "thousands, not millions per event" assumption the CSV
  export already relies on) and aggregating in memory. A cross-event version of these three would
  mean paginating every registration for every event on every dashboard load — exactly the
  scan-equivalent cost this platform's zero-scan design has avoided since Milestone 2.
- Conversion Trend buckets by UTC calendar day (`registeredAt.slice(0, 10)`), not localized to
  the event's own `timezone` field — acceptable for a trend line, called out here so it's not a
  surprise if a registration near midnight lands on the "wrong" local day.

## 8. Error monitoring

| Category | Mechanism |
|---|---|
| Registration failures | `registration_failed` GA4 event (client) + existing `logger.error("registration_failure", …)` (server, `registration.service.ts`, since Milestone 3) |
| API failures | `reportApiError()` → GA4 `exception` event; server-side failures already logged per-route via `logger.error`/`logger.warn` |
| JavaScript errors | `window.addEventListener("error"/"unhandledrejection", …)` in `AnalyticsProvider` → `reportJsError()` → GA4 `exception` event + `logger.error("client_js_error", …)` |
| Failed analytics events | Every dispatch inside `track()`/`mirrorToCapi()` is wrapped in try/catch; a failure logs `analytics_dispatch_failed` and reports its own GA4 `exception` (best-effort — never throws into the calling component) |

This is intentionally not a third-party error-tracking service (Sentry, etc.) — GA4's own
`exception` event plus this platform's existing structured `logger` cover the four categories
Milestone 7 asks for without adding new infrastructure.

## 9. Debug instructions

- **GA4 / GTM**: open DevTools → Console, run `window.dataLayer` to see every event pushed so
  far. Install the [Tag Assistant](https://tagassistant.google.com/) Chrome extension for a live
  view of GA4/GTM tag firing, or append `?gtm_debug=x` to the URL for GTM's built-in preview
  mode.
- **Meta Pixel**: install the "Meta Pixel Helper" Chrome extension — it flags missing/duplicate
  PageView, ViewContent, Lead, and CompleteRegistration events on the current page in real time.
- **Meta CAPI**: set `META_TEST_EVENT_CODE` (from Events Manager → Test Events) in the
  environment; every CAPI payload includes it automatically (`sendMetaCapiEvent`), and matching
  browser Pixel events for the same `eventID` should show as deduplicated in the Test Events tab.
- **Server-side CAPI failures**: search server logs for `"message":"meta_capi_failed"` — the
  structured context includes `eventName`, `eventId`, and `reason`.
- **UTM/attribution cookies**: DevTools → Application → Cookies → look for
  `_attribution_first`/`_attribution_last` (JSON-encoded `UtmInput`). Clear them to simulate a
  fresh first-touch visit.
- **Admin Analytics data**: `GET /api/admin/analytics` (overview) and
  `GET /api/admin/analytics/:eventId` (per-event breakdown) — both require `VIEW_ANALYTICS` and
  return the same envelope as every other API route (`{ data, error }`); call them directly
  (with an admin session cookie) to inspect the raw aggregates the Dashboard cards render.
