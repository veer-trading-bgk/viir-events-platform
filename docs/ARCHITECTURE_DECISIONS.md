# Architecture Decisions — Viir Trading Events Platform (V2)

| | |
|---|---|
| **Document** | ARCHITECTURE_DECISIONS.md |
| **Purpose** | Why the system is built the way it is — read this before changing something that looks "wrong" but is actually deliberate |
| **Depends on** | `SYSTEM_ARCHITECTURE.md` / `DATABASE_SCHEMA.md` / `DYNAMODB_SCHEMA.md` (the *what*), this document (the *why*) |

> Format: one decision, the alternatives considered, why this one won, and what it costs. If
> you're about to "fix" something that seems odd, check here first — it may be a deliberate
> trade-off with a documented reason, not an oversight.

---

## 1. DynamoDB single-table design, not a relational database

**Decision:** One DynamoDB table holds every entity (Event, Registration, Speaker, Venue,
Campaign, AdminUser, Session, SiteSettings), distinguished by `PK`/`SK` prefixes, with three
GSIs covering every cross-entity read the app needs.

**Alternatives considered:** Postgres/RDS (relational, familiar query flexibility); DynamoDB
with one table per entity (closer to a relational mental model).

**Why DynamoDB, single-table:** The registration path is the single business-critical flow
(PRD.md's Vision) and must survive a traffic spike from a Meta Ads campaign going live without
capacity planning — DynamoDB's on-demand mode absorbs that without provisioning work. Single-
table (vs. one table per entity) keeps every access pattern to one request: an event page needs
its venue and speakers in one read, not three round trips across three tables.

**Cost:** Every access pattern must be designed *before* it's needed — DynamoDB has no ad-hoc
`JOIN`/`GROUP BY`. This is why Admin Analytics' cross-event aggregates are scoped the way they
are (see §9) and why adding a genuinely new query shape later means adding a new GSI or a
denormalized shadow item, not just writing a new SQL query. See `DYNAMODB_SCHEMA.md` for the
full key design.

## 2. Zero-scan discipline — every read is a GetItem or a Query, never a Scan

**Decision:** No code path in this app issues a `Scan`. Bounded reference data (Speaker, Venue,
Campaign, AdminUser) uses a "directory partition" (one shared partition per entity type,
Query-able as a whole because it stays in the tens-to-low-thousands range). High-volume data
(Registration) is partitioned per-event, with GSIs and shadow items for every alternate lookup
(by phone, by email, by campaign, by UTM source).

**Why:** A `Scan` degrades linearly with table size and competes for the same throughput as
every other read — fine in a demo, a production incident waiting to happen once the table has
real volume. Designing every access pattern up front costs more thinking time at build time and
buys predictable performance at any scale.

**Cost — the one place this really bites:** there is no zero-scan way to answer "registrations
broken down by UTM source, across *every* event at once." See §9 for how Admin Analytics works
around this rather than compromising the zero-scan rule.

## 3. Repository → Service → API layering

**Decision:** Every entity has a `Repository` (raw DynamoDB commands only), a `Service`
(business rules — capacity checks, idempotency, slug generation, permission-adjacent logic),
and a thin API route handler (parses the request, calls the service, formats the response).

**Why:** Services are unit-tested against a mocked repository (see any `*.service.test.ts`) with
zero real network calls — this is what makes the 148-test suite run in seconds, not minutes.
Repositories are the only place that knows DynamoDB exists at all, so a future storage change
would only ever touch that layer.

**Cost:** More files/indirection than putting DynamoDB calls directly in route handlers. Worth
it the first time a business rule (e.g., the capacity check) needs testing without a real AWS
account.

## 4. Cursor-based pagination, not page/limit/total

**Decision:** Every list endpoint returns `{ items, nextCursor }`, not `{ items, page, limit,
total }`. `API_SPEC.md` originally drafted the page/limit/total convention; it was corrected in
the Event Engine milestone once DynamoDB's actual pagination model (an opaque
`LastEvaluatedKey`) was implemented against.

**Why:** DynamoDB has no cheap way to compute a global "total" count for a Query — doing so
would mean reading every matching item just to count them, defeating the whole point of a
paginated read. A cursor is what DynamoDB actually gives you; pretending otherwise would mean
either lying about `total` or paying to compute it.

**Cost:** No "jump to page 5" UI is possible — every admin list screen is "load more," not page
numbers. This is a real, permanent UX constraint, not a temporary gap.

## 5. RBAC via named permissions + a role hierarchy, checked server-side only

**Decision:** Two complementary mechanisms: `roleMeetsMinimum` (a strict hierarchy — "does this
role meet or exceed X") for the small number of endpoints that map cleanly onto a rank cutoff,
and named `PERMISSION.*` checks (`hasPermission`) for everything else, since `marketing_analyst`
and `event_manager` are siblings in capability, not strictly ordered. Every admin API route
enforces one of these itself — the admin UI hides buttons a role can't use, but that's a UX
courtesy, never the actual gate.

**Why "never rely on UI-only security":** hiding a button is trivial to bypass (open devtools,
call the API directly). Every permission check that matters lives in the route handler, proven
by this milestone's live test: a direct `curl` to a mutation endpoint without the right
role/CSRF token was rejected exactly the same way the hidden UI button would have been.

## 6. CSRF via double-submit cookie, not synchronizer tokens or SameSite alone

**Decision:** Login sets two cookies — `admin_session` (`HttpOnly`, the real credential) and
`admin_csrf` (readable by JS, a random token). Every state-changing admin request must echo the
CSRF cookie's value back as an `X-CSRF-Token` header; the server compares the two with a
timing-safe equality check.

**Why not `SameSite=Lax` alone:** `SameSite=Lax` already blocks most cross-site POSTs, but
double-submit is defense-in-depth against edge cases (subdomain takeover, browser bugs, older
clients) at near-zero cost — the token is generated once at login, not per-request.

**Why not a full synchronizer-token pattern (server-side token storage keyed per-form):**
double-submit needs no additional server-side state beyond what the session already tracks
(`Session.csrfToken`), and is simpler to reason about for a single-page-app-style admin UI
where there's one "session," not many concurrent forms needing independent tokens.

## 7. Session storage in DynamoDB, not JWT or Redis

**Decision:** A `Session` is a real, revocable DynamoDB item (`SESSION#<tokenHash>`), not a
self-contained JWT. The raw token lives only in the client's `HttpOnly` cookie; DynamoDB stores
an HMAC of it (keyed by `SESSION_SECRET`), never the raw value.

**Why not JWT:** a JWT can't be revoked before its expiry without a denylist — which is just a
database lookup by another name, so it doesn't actually avoid the "check a store on every
request" cost, while giving up the ability to instantly kill a compromised session.

**Why not Redis for session storage:** would add a second piece of infrastructure to operate
and pay for, when DynamoDB (already required for everything else) can serve this exact access
pattern (`GetItem` by hashed token) for free within the existing table.

## 8. Password hashing: `scrypt` (Node built-in), not `bcrypt`

**Decision:** `crypto.scrypt` (Node's standard library), not the `bcrypt` npm package.

**Why:** `scrypt` is an OWASP-accepted memory-hard KDF, and it's a Node built-in — zero new
dependency, so no native-binding install failures on any deployment platform. `bcrypt` (the
package) needs native compilation; that's an operational risk with zero benefit here.

**What's non-negotiable regardless of algorithm:** the login path always runs the full hash
computation and a `timingSafeEqual` comparison, even for a nonexistent email (`getDummyHash`) —
closing the timing side-channel that would otherwise let an attacker enumerate valid admin
emails by response-time alone.

## 9. Admin Analytics: per-event aggregation for source/UTM/trend, cross-event only where it's free

**Decision:** "Registrations by Event" and "Top Performing Events" are cross-event and free
(they read each event's already-maintained `registrationCount` counter). "Registrations by
Campaign" is cross-event via a small bounded fan-out (Campaign is bounded reference data, so
listing every campaign and paginating each one's registrations to completion is cheap).
"Registrations by Source," "UTM Breakdown," and "Conversion Trend" are deliberately scoped to
**one event at a time** — the admin picks an event first, same as Registration Management.

**Why:** per §2, there's no zero-scan way to group by UTM source across every event's
registrations at once — doing so would mean paginating every registration for every event on
every dashboard load, which is a scan by another name. Scoping to one event keeps the read
bounded and fast.

**Cost:** a marketing analyst who wants "top sources across all events combined" has to check
each event individually, or export CSVs and combine them outside the app. If that becomes a
real, frequent need, the fix is a new denormalized shadow item or GSI purpose-built for it — a
deliberate schema addition, not something to shortcut with a Scan.

## 10. UTM attribution: both first-touch and last-touch, stored per registration

**Decision:** Every registration stores two independent attribution snapshots — `utm` (last
touch, captured fresh at the moment of registration) and `firstTouchUtm` (first touch, persisted
client-side via a 90-day cookie from the visitor's very first page view, resent at
registration regardless of what the *current* visit's campaign parameters are).

**Why both:** last-touch is what reconciles against ad-platform campaign reports (what did the
platform's own attribution model credit); first-touch answers "what actually got this person to
notice us in the first place," which can be a different, earlier campaign than whatever they
clicked most recently. Neither alone tells the full story for a multi-touch buyer journey.

**Why cookies, not server-side session tracking:** the visitor isn't authenticated, so there's
no server-side session to attach state to before they register — a first-party cookie is the
only mechanism that survives a visit → browse → return-later → register journey.

## 11. Analytics dispatch: one centralized `track()` function, nothing calls `gtag`/`fbq` directly

**Decision:** `lib/analytics/track.ts` is the only place that calls `sendGAEvent`/
`sendGTMEvent`/`window.fbq`. Every component that needs to report an event (the registration
form, calendar-download buttons, outbound links) calls `track(eventName, options)` instead.

**Why:** a scattered set of direct `gtag`/`fbq` calls across components is exactly what made
V1's Meta Pixel integration fragile (duplicate-fire bugs, inconsistent event naming). One
funnel point means one place to fix a dedup bug, one place to add a new destination (a future
ads platform), and one event-name vocabulary (`lib/analytics/events.ts`) instead of ad hoc
strings scattered through the codebase.

## 12. GA4 + GTM both loaded independently via `@next/third-parties`

**Decision:** Both `<GoogleAnalytics>` and `<GoogleTagManager>` (Next.js's own recommended
integration package) are mounted, each independently configurable (Site Settings or env var).
GTM is *not* the only way GA4 loads — GA4 loads directly too.

**Why:** `SiteSettings` already had separate `defaultGa4Id`/`defaultGtmId`/`defaultMetaPixelId`
fields from an earlier milestone, confirming the original intent was three independently-
configurable systems, not "GTM manages everything." GTM's actual value here is as a general
container for *future* tags a marketer adds without a deploy — not as a required intermediary
for GA4/Meta, which already have first-class support.

**Cost — the CSP trade-off:** because GTM can load arbitrary future tags from its own UI, the
Content-Security-Policy's `script-src`/`connect-src` had to name known domains explicitly rather
than use a strict nonce-based policy. A new GTM tag from an unlisted domain will be silently
blocked until that domain is added to `next.config.mjs`. See `DEPLOYMENT.md` §10.

## 13. Security headers applied at the response-envelope layer, not per-route or via `middleware.ts`

**Decision:** `successResponse`/`errorResponse` (`lib/api/response.ts`) apply
`applySecurityHeaders` internally, rather than each of ~30 route handlers calling it themselves,
and rather than a global Next.js `middleware.ts`.

**Why not per-route:** that was tried first (only the login route called it) and silently rotted
— every other route shipped without the headers because nothing forced the discipline. Fixing
it at the shared envelope layer makes it structurally impossible to forget on a new route.

**Why not `middleware.ts`:** a global middleware runs on *every* request including the public
HTML pages, which have their own separate header story (the CSP/HSTS/frame-ancestors set in
`next.config.mjs`'s `headers()`). Keeping the API envelope's headers (`Cache-Control: no-store`,
etc.) scoped to `lib/api/response.ts` avoids the two mechanisms fighting over the same requests.

## 14. Timezone conversion via double-formatted `Intl.DateTimeFormat`, no `date-fns-tz` dependency

**Decision:** `lib/timezone.ts` converts between a `datetime-local` input's "wall clock" value
and a UTC instant by formatting the same instant twice (once as UTC, once in the target IANA
zone) and diffing the offset — not a timezone library.

**Why:** closes a real V1 bug (assuming the admin's own browser timezone matched the event's
intended timezone) without adding a dependency for what's fundamentally a ~30-line algorithm
using only what V8/Node already ships. Simpler to audit than trusting a library's DST edge-case
handling blindly, and one fewer package to keep patched.

## 15. Event landing pages: one dynamic template (`/e/[slug]`), root `/` redirects to "the current one"

**Decision:** Every event, regardless of type (Webinar/Workshop/Investor Awareness
Program/Offline Event), renders through the same `/e/[slug]` template, driven entirely by
`EVENT_TYPE_LABELS` and the event's own data — never a hardcoded "Webinar" string anywhere.
Root `/` resolves the soonest upcoming published event (the same `listByStatus` query the admin
dashboard uses) and redirects there server-side.

**Why a redirect instead of rendering the event inline at `/`:** existing ad campaigns and
bookmarks already point at the bare domain; a redirect keeps that working automatically for
whatever event is "current" without ever duplicating the same content at two URLs (bad for SEO
canonicalization) or needing a manually-maintained "which event is featured" admin toggle.

## 16. Rate limiting via DynamoDB fixed-window counters, not a dedicated service

**Decision:** `checkAndIncrementRateLimit` writes to the same table, using a time-bucketed key
(`Keys.rateLimitCounter`) so each window is a brand-new item — one atomic
`if_not_exists(...) + :one` update, no read-modify-write race, TTL cleans up old windows
automatically. Applied to both admin login (per Milestone 1's original security review) and
public registration (added in the Final Milestone hardening pass, after live testing surfaced
that it had been missing entirely).

**Why not Upstash/a dedicated rate-limiting service:** same reasoning as session storage (§7)
— avoid a second piece of infrastructure when the existing table already does this well within
its existing zero-scan design.

## 17. Staying on Next.js 14.x through the Final Milestone, not upgrading to 15

**Decision:** The Final Milestone hardening pass found several `npm audit`-flagged advisories
against `next` that are fixed only in Next 15. The app stays on 14.2.35 (the latest 14.x patch)
rather than upgrading.

**Why:** Next 15 is a real migration (React 19, changed `cookies()`/`headers()` async semantics,
different caching defaults) — explicitly out of scope for a milestone whose brief was "no
architecture changes." Shipping a rushed major-version bump inside a hardening pass would risk
introducing exactly the kind of regression the hardening pass exists to prevent. See
`DEPLOYMENT.md` §10 for the specific mitigating context (why the known advisories don't apply
to an unauthenticated attacker in this app's actual configuration) and `LAUNCH_CHECKLIST.md` §5
for tracking the upgrade as its own scheduled project.

## 18. No automated end-to-end test harness

**Decision:** Test coverage is unit/service-level (mocked DynamoDB client, ~150 tests) plus
manual, thorough verification against a real local DynamoDB instance at the end of each
milestone (documented in each milestone's delivery notes). No Playwright/Cypress suite, no
CI-integrated real-DynamoDB test run.

**Why:** standing up permanent E2E infrastructure (a test DynamoDB instance + a running Next
server, wired into CI) is itself an architecture decision with real ongoing cost (slower CI,
more infrastructure to maintain) — not something to bundle unprompted into milestones whose
brief didn't ask for new infrastructure. The manual verification performed at each milestone's
end was genuinely thorough (real registrations, real capacity/rate-limit/CSRF enforcement, real
admin sessions) — see `LAUNCH_CHECKLIST.md` §5 for this tracked as a deliberate, scoped future
project rather than a gap nobody noticed.
