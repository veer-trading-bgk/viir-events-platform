# Changelog — V1 Prototype to V2 Platform

| | |
|---|---|
| **Document** | CHANGELOG.md |
| **Purpose** | The history of what this platform was, what it became, and why — one milestone at a time |

> **A note on numbering:** `ROADMAP.md` is the *original planning draft*, written before
> implementation started, and uses its own milestone numbers/names (its M1 "Critical Security"
> through M10 "Production Release"). What's below is what was *actually built*, in the order it
> was actually built, under the milestone names used during implementation — they don't map
> 1:1 onto the draft (implementation combined several draft milestones together, most visibly
> the draft's M1/M2/M3 folding into what shipped as "Milestones 1–4"). `ROADMAP.md` has inline
> annotations reconciling specific items where the two diverge. Treat this document, not the
> draft, as the historical record of what happened.

---

## V1 — The original prototype (pre-V2)

A single hardcoded webinar landing page, built to get *something* live quickly. By the time V2
began, prior Code Quality, CTO/Architecture, and CRO/UX audits had identified the following as
unacceptable for continued production use (see `PRD.md`'s Vision and Business Goals):

- **Hardcoded admin credentials** checked client-side, in two separate places
  (`app/admin/page.tsx` and a `set-webinar-dates` API route) — a plaintext email/password pair
  shipped in the client bundle.
- **`localStorage`-relay registration flow:** the form wrote to `localStorage`, hard-navigated to
  `/thank-you`, which then made the *real* network calls — silently losing registrations on a
  closed tab, blocked storage, or a network drop mid-redirect.
- **No first-party registration database** — the real persistence target was an external,
  undocumented AWS API Gateway endpoint the V2 team didn't control.
- **One event, hardcoded** — no way to run more than one webinar at a time, no admin control
  over what visitors actually saw (the admin panel didn't actually control the live site).
- **No RBAC, no sessions, no audit log** — anyone with the hardcoded password had unlimited
  access, indistinguishable from anyone else.
- Direct WhatsApp/Interakt integration and Meta Pixel/CAPI tracking, functional but tightly
  coupled to the single-webinar assumption throughout.

## Milestones 1–4 — Core Foundation, DynamoDB Data Layer, Event Engine & Registration APIs, Authentication & Admin Foundation

*(Completed and approved before the implementation session covered in detail below; summarized
from their approved deliverables.)*

- Established the DynamoDB single-table design (`DYNAMODB_SCHEMA.md`) — Event, Registration,
  Speaker, Venue, Campaign, AdminUser, Session, SiteSettings, all in one table, zero-scan access
  patterns via three GSIs and shadow items.
- Repository → Service → API layering established as the standing convention for every entity.
- Full `Event` CRUD generalized from the single hardcoded webinar — multi-event, multi-type
  (Webinar, Workshop, Investor Awareness Program, Offline Event) from the start.
- `POST /register` replacing the `localStorage`-relay pattern: direct, idempotent, server-
  persisted registration with capacity checks and UTM/click-ID capture.
- Real authentication: `AdminUser` with `scrypt`-hashed passwords, DynamoDB-backed sessions,
  `HttpOnly`/`Secure`/`SameSite=Lax` cookies, CSRF double-submit, role-based
  `requireAuth`/`requirePermission` middleware, IP-based login rate limiting + account lockout,
  structured audit logging.
- Named-permission RBAC (`PERMISSION.*`) layered on top of a role hierarchy
  (`super_admin`/`event_manager`/`marketing_analyst`/`viewer`).

## Milestone 5 — Admin Dashboard

Gave non-technical staff real, authenticated control over the platform for the first time.

- Dashboard home (KPI summary: total/upcoming events, total registrations, recent
  registrations, event status breakdown).
- Full Event CRUD UI (create/edit/publish/draft/archive), Speaker/Venue management,
  Campaign/UTM management with attribution views, Site Settings screen (Super Admin only).
- Registration Management: per-event table, search/filter, CSV export, cursor-based pagination,
  registration detail view.
- Permission-aware navigation — UI hides what a role can't do, while every underlying route
  independently enforces the same permission server-side.
- **Removed:** the V1 admin page (`app/admin/page.tsx`) and its hardcoded credentials, and two
  more legacy routes (`webinar-dates`, `set-webinar-dates`) carrying the same hardcoded-password
  pattern.
- **Bug found and fixed:** dead state in the Event edit screen (`currentSpeakers` was declared
  but never populated) — traced to a missing endpoint, fixed by exposing the already-implemented
  `EventRepository.listSpeakers` via a new small route rather than inventing new logic.

## Milestone 6 — Public Landing Page V2

Replaced the entire V1 public site with a data-driven, multi-event-capable funnel.

- `/e/[slug]` — one dynamic template rendering any event, any type, driven entirely by real
  Event/Venue/Speaker/SiteSettings data; root `/` redirects to the soonest upcoming published
  event.
- Registration form posts directly to `/api/register` — no `localStorage`, inline validation,
  loading/success/error states, capacity/registration-closed messaging.
- Thank You page rebuilt: real event/date/time/venue, `.ics` calendar download, Google Calendar
  link, no fake e-book/WhatsApp-automation content (an honest "we'll message you closer to the
  date" placeholder instead, since WhatsApp automation was explicitly out of scope).
- SEO: per-event `generateMetadata` (title/description/OG/Twitter/canonical), `Event` JSON-LD,
  dynamic sitemap, `robots.txt`.
- Performance/Accessibility: Lighthouse 98/100/100/100 (mobile), achieved by removing two unused
  Google Font families, fixing a `dl`/`dt`/`dd` structural misuse, and fixing two color-contrast
  failures.
- **Removed:** every remaining V1 landing-page component (`header`, `hero`,
  `course-overview`, `host-section`, `testimonials`, `footer`, `registration-form`, plus several
  already-orphaned experiments), the `aos`/`canvas-confetti` dependencies, and the
  `send-whatsapp-message`/legacy `webinar-dates` API routes.
- **Critical bug found and fixed during live verification:** `capacity` is a DynamoDB reserved
  keyword, used unaliased in a `ConditionExpression` since Milestone 3 — every registration
  against a *capacity-limited* event had been silently failing with a generic conflict error the
  entire time (unlimited-capacity events never hit the bug, which is why it went unnoticed, and
  the existing test suite mocks DynamoDB so it never validated real expression syntax). Found by
  testing the registration flow against a real local DynamoDB instance rather than trusting
  mocked tests alone — see `ARCHITECTURE_DECISIONS.md` §"reserved keywords" note.

## Milestone 7 — Analytics, Tracking & Conversion Attribution

- GA4 + GTM via `@next/third-parties` (Next.js's recommended integration), Meta Pixel with
  standard-event mapping, server-side Meta Conversions API with retry handling and
  event-ID-based deduplication against the browser Pixel.
- One centralized `track()` dispatch layer (`lib/analytics/`) — no component calls
  `gtag`/`fbq`/`dataLayer.push` directly.
- First-touch *and* last-touch UTM attribution, both persisted per registration (previously
  only last-touch was captured, and — a second gap found — it was captured but never actually
  exposed past the DynamoDB item to any admin screen or API response).
- Admin Analytics: Registrations by Event, Top Performing Events, Registrations by Campaign
  (all cross-event), Registrations by Source / UTM Breakdown / Conversion Trend (deliberately
  per-event — see `ARCHITECTURE_DECISIONS.md` §9 for why).
- `docs/ANALYTICS.md` — event catalog, naming conventions, attribution model, debug procedures.

## Final Milestone — Production Hardening & Launch Readiness

A full audit across every prior milestone, not new features.

- **Critical fix:** `POST /api/register` — the single most abuse-exposed public endpoint — had
  no rate limiting at all until this pass (login had one from Milestone 1; registration was
  missed). Added, verified live (the 21st rapid attempt from one IP correctly returned `429`).
- Security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`,
  `Cache-Control: no-store`) had only ever been wired into one of ~30 API routes despite a
  docstring claiming broader coverage — moved to the shared response-envelope layer so it's
  automatic everywhere. Added a `Content-Security-Policy`, `Strict-Transport-Security`, and
  `Permissions-Policy` that didn't exist before, verified live to cause zero console errors and
  no impact on GA4/GTM/Meta Pixel.
- `next.config.mjs`'s `typescript.ignoreBuildErrors` (inherited from the original scaffold,
  `true` the entire project) flipped to `false` — the build now genuinely enforces type safety,
  verified to still pass cleanly.
- Removed `nodemailer` (several high-severity CVEs, entirely unused — email automation was
  always out of scope) and two nonsensical dependencies (`fs`/`path` — Node built-ins that never
  needed to be npm packages).
- Added React error boundaries (`app/error.tsx`, `app/global-error.tsx`,
  `app/admin/(dashboard)/error.tsx`) — none existed anywhere before; a rendering crash showed
  Next.js's generic default screen.
- Filled two test-coverage gaps: `SettingsService` and `requirePermission` had zero tests.
- `docs/DEPLOYMENT.md`, `docs/RUNBOOK.md`, `docs/LAUNCH_CHECKLIST.md` written.
- Comprehensive live re-verification: real admin login → CSRF-protected mutation → registration
  with real capacity enforcement (3/3 succeed, 4th correctly `409`) → rate limiting (21st attempt
  correctly `429`) → CSV export with the new UTM columns → calendar download → Admin Analytics —
  all against real DynamoDB, all passing. Lighthouse re-confirmed at 98/100/100/100 with the new
  security headers/CSP in place.
- Production Readiness Score: 93/100, Go recommendation — see the Final Milestone's delivery
  notes for the full scoring rationale and the specific items deliberately deferred (tracked in
  `LAUNCH_CHECKLIST.md` §5: ESLint setup, the Next.js 15 upgrade, an automated E2E harness).

## This documentation pass

`ARCHITECTURE_DECISIONS.md`, `HANDOVER.md`, and this file added — no code changes. Written to
make the preceding eight milestones' worth of decisions legible to a future maintainer without
needing to reconstruct them from commit history or conversation logs.
