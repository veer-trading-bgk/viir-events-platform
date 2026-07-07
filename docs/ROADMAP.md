# Implementation Roadmap — Viir Trading Events Platform (V2)

| | |
|---|---|
| **Document** | ROADMAP.md |
| **Version** | 2.0.0-draft |
| **Status** | Draft — sequencing proposal, no implementation started |
| **Depends on** | `PRD.md`, `SYSTEM_ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `API_SPEC.md` |

> Sequencing logic: security and data-durability come before features (you cannot safely build an event engine on top of a platform with a hardcoded admin password); the registration path is fixed before the event engine is generalized, because it's the single business-critical flow; SEO/performance/testing land once there is real functionality worth measuring and protecting.

---

## Milestone 1 — Critical Security

**Objectives:** Eliminate every Critical/High finding from the prior Security Review before any new feature work begins.

**Deliverables:**
- `AdminUser` table with hashed passwords (no plaintext, no client-side credential comparison).
- Server-verified session issuance (`POST /login` / `POST /logout`) with `httpOnly`, `Secure` cookies.
- Role-based authorization middleware enforced on every admin route.
- Rate limiting on all public write endpoints.
- Secrets management audit: confirm no credential/API key exists in client-shipped code.
- `admin_audit_log` table wired to all admin write actions.

> **Delivered in implementation-session Milestone 4 (Authentication & Admin Foundation):**
> AdminUser + hashed passwords (scrypt), server-verified sessions (`Session` entity in
> DynamoDB, `HttpOnly`/`Secure`/`SameSite=Lax` cookies, CSRF double-submit), role-based
> `requireAuth`/`requirePermission` middleware enforced on the Event CRUD routes, IP-based
> login rate limiting + account lockout, and structured audit-log events (login/logout/failed
> login/permission-denied/password-changed) via `lib/logger.ts` — not a separate persisted
> `admin_audit_log` **table**, a deliberately smaller scope than originally drafted here (a
> queryable audit table is an easy additive upgrade later if compliance/reporting needs it).
> **Not yet done:** rate limiting on `/api/register` and the Event mutation routes themselves
> (only `/api/auth/login` is rate-limited) — flagged as an open item, not silently dropped.

**Dependencies:** None — can start immediately; does not require the full event engine.

**Acceptance Criteria:**
- No hardcoded credential exists anywhere in source or the client bundle.
- Every admin route returns `401`/`403` correctly under automated test for an unauthenticated or under-privileged caller.
- Public POST endpoints reject excess requests per IP within defined thresholds.
- A follow-up security pass finds zero carried-over Critical/High findings.

**Estimated Complexity:** Medium.

---

## Milestone 2 — Registration System

**Objectives:** Replace the `localStorage`-relay registration pattern with a direct, server-persisted, idempotent registration flow.

**Deliverables:**
- `Registration`, `UTM`, `Campaign` tables live.
- `POST /register` implemented per `API_SPEC.md`, including idempotency-key handling and capacity checks.
- Confirmation page reads state from a `registrationId` (query string / server response), not browser storage.
- Attribution capture (UTM parameters, Meta click IDs) wired into every registration.

**Dependencies:** Milestone 1 (secure foundation, `AdminUser` for any admin-facing registration views); a minimal `Event` table (can be a single hardcoded row initially, generalized in Milestone 3).

**Acceptance Criteria:**
- A registration submitted, followed immediately by closing the tab, is still present in the database.
- Duplicate submissions with the same idempotency key do not create duplicate records.
- The confirmation page correctly displays the specific event and date/time registered for.
- At least one attribution field (UTM or click ID) is captured end-to-end in a test registration.

**Estimated Complexity:** High.

---

## Milestone 3 — Event Engine

**Objectives:** Generalize from one hardcoded webinar to full multi-event support across all required event types.

**Deliverables:**
- `Event`, `event_types`, `Speaker`, `Venue`, `event_speakers` tables live.
- Full `Event` CRUD per `API_SPEC.md` (`GET/POST /events`, `PUT/DELETE /events/:id`, `GET /events/:slug`).
- Slug-based public routing (`/events/:slug`).
- Recurring-event support via `series_id`.

**Dependencies:** Milestone 2 (registration must point at a real `Event.id`, not a hardcoded placeholder).

**Acceptance Criteria:**
- An admin can create two events of different types, both open for registration simultaneously.
- Each event is reachable at its own slug with correct, distinct data.
- A recurring series of 3 dates is represented as 3 linked `Event` rows reportable as one series.

**Estimated Complexity:** High.

---

## Milestone 4 — Landing Page Template

**Objectives:** Replace V1's hand-built, hardcoded single page with a reusable, data-driven template that renders any `Event`.

**Deliverables:**
- `EventHero`, `EventDetails`, `SpeakerCard`, `VenueInfo`, `RegistrationForm`, `Testimonials`, `FAQ` components driven entirely by `Event`/`Speaker`/`Venue` data (per `SYSTEM_ARCHITECTURE.md` §4).
- Dynamic registration-question rendering from `Event.registration_questions`.
- The current production V1 content re-expressed as a single `Event` record, to prove the template generalizes without losing existing functionality.

**Dependencies:** Milestone 3 (the `Event` data model this template is driven by must exist first).

**Acceptance Criteria:**
- Creating a new `Event` via the admin dashboard produces a fully working landing page with zero component changes.
- The existing production webinar's content is reproducible as one `Event` record rendered through this template.

**Estimated Complexity:** Medium-High.

---

## Milestone 5 — Admin Dashboard

**Objectives:** Give non-technical staff real, authenticated control over events, registrations, and settings — replacing V1's disconnected, `localStorage`-only admin page.

**Deliverables:**
- Authenticated dashboard home (KPI summary).
- Event list/create/edit/publish/cancel screens.
- Registration table with filter and CSV export.
- Settings screen (`GET/PUT /settings`), Super Admin only.
- Role-appropriate navigation (Event Manager, Marketing Analyst, Super Admin see different capabilities).

**Dependencies:** Milestone 1 (auth/RBAC), Milestone 3 (`Event` API), Milestone 2 (`Registration` API).

**Acceptance Criteria:**
- Publishing an event in the dashboard makes it live at its public slug immediately, with no separate sync step.
- A `marketing_analyst`-role user cannot access the settings screen; a `super_admin` can.
- Exporting registrations for a specific event produces a correct, filtered CSV.

**Estimated Complexity:** High.

---

## Milestone 6 — Analytics

**Objectives:** Deliver funnel and attribution reporting per event and in aggregate.

**Deliverables:**
- `GET /analytics` per `API_SPEC.md`.
- Per-event dashboard view: registrations, conversion rate, source/campaign breakdown, attendance/show-up rate (once Milestone 8's Attendance capture is minimally available, or estimated from registrations alone in the interim).
- CSV export of analytics data.

**Dependencies:** Milestone 2 (`Registration`/`UTM` data), Milestone 3 (`Event` data), `Campaign` table.

**Acceptance Criteria:**
- An admin can view registrations broken down by UTM source for a specific event.
- Aggregate (cross-event) view matches the sum of per-event views.
- Exported CSV data reconciles with the on-screen totals.

**Estimated Complexity:** Medium.

---

## Milestone 7 — SEO

**Objectives:** Give every event correct, unique discoverability signals.

**Deliverables:**
- Per-event `generateMetadata` (title, description, canonical, Open Graph, Twitter card) sourced from `Event.meta_title`/`meta_description`.
- `Event` and `FAQPage` JSON-LD structured data.
- Dynamic sitemap including all `published` events, excluding `draft`/`cancelled`.
- `robots.txt` disallowing `/admin`.

**Dependencies:** Milestone 3 (`Event` data), Milestone 4 (template to embed metadata/structured data into).

**Acceptance Criteria:**
- Two different events produce two different, correct `<title>`/OG previews when shared.
- Structured data for a sample event page validates against a standard structured-data testing tool.
- The sitemap updates automatically when a new event is published, with no manual step.

**Estimated Complexity:** Low-Medium.

---

## Milestone 8 — Performance

**Objectives:** Restore Server-Component-first rendering and address the image/caching issues identified in the prior Performance Audit.

**Deliverables:**
- Event pages rendered as Server Components with client islands limited to the registration form and any genuinely interactive widgets.
- `next/image` properly configured (remote patterns, optimization enabled) for event/speaker imagery.
- ISR (time-based revalidation) for the public events listing and individual event pages.

**Dependencies:** Milestone 3, Milestone 4.

**Acceptance Criteria:**
- Lighthouse mobile performance score meets the target defined in `PRD.md` §3 on a representative event page.
- Core Web Vitals (LCP, CLS, INP) meet the targets in `PRD.md` §3.
- Publishing an event update is reflected on the public page within the configured revalidation window without a full redeploy.

**Estimated Complexity:** Medium.

---

## Milestone 9 — Testing

**Objectives:** Establish automated regression coverage commensurate with the registration flow's business criticality.

**Deliverables:**
- Unit tests for validation logic and business rules (capacity checks, idempotency, RBAC checks).
- Integration tests for the API layer (`/events`, `/register`, `/registrations`, `/auth`, `/analytics`, `/settings`).
- One end-to-end test (e.g., Playwright) covering the full registration happy path against a representative event.
- CI pipeline (typecheck, lint, unit/integration tests, build) required to pass before merge.

**Dependencies:** Milestones 2–6 substantially complete (there must be real functionality to test).

**Acceptance Criteria:**
- CI blocks a merge that breaks the registration end-to-end test.
- CI blocks a merge with a failing typecheck or lint error (directly reversing V1's `ignoreBuildErrors`/`ignoreDuringBuilds` configuration).
- Test suite runs in a bounded, practical time for a normal development loop.

**Estimated Complexity:** Medium-High.

---

## Milestone 10 — Production Release

**Objectives:** Cut over to V2 safely without disrupting the live, revenue-generating V1 production branch.

**Deliverables:**
- A documented migration/rollout plan (data migration where applicable, DNS/routing cutover strategy).
- Monitoring and alerting for the new API layer and registration flow (error rates, latency, failed reminder sends).
- A tested rollback plan back to V1 if V2 regresses registration volume or reliability.
- Final documentation handoff (updated `README`, `.env.example`, on-call/runbook notes).

**Dependencies:** All prior milestones.

**Acceptance Criteria:**
- V2 handles a full production traffic cycle with no regression in registration volume versus V1's baseline.
- Rollback to V1 has been executed at least once in a staging/rehearsal context and verified to work.
- Monitoring dashboards are live and alert on registration-flow failures before they accumulate significant lead loss.

**Estimated Complexity:** Medium.

---

## Milestone Sequencing Overview

```
M1 Critical Security
   └─▶ M2 Registration System
          └─▶ M3 Event Engine
                 └─▶ M4 Landing Page Template ──┬─▶ M7 SEO
                        └─▶ M5 Admin Dashboard   │
                               └─▶ M6 Analytics  │
                                                  └─▶ M8 Performance
                                                         └─▶ M9 Testing
                                                                └─▶ M10 Production Release
```

M7 (SEO) and M8 (Performance) can proceed in parallel once M4 lands, provided team capacity allows; M9 (Testing) should begin incrementally alongside M2–M6 rather than solely at the end, even though its *completion* gate sits before M10.
