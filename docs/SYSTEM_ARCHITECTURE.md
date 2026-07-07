# System Architecture — Viir Trading Events Platform (V2)

| | |
|---|---|
| **Document** | SYSTEM_ARCHITECTURE.md |
| **Version** | 2.0.0-draft |
| **Status** | Draft — proposed target architecture, not yet implemented |
| **Depends on** | `PRD.md` (requirements), informs `DATABASE_SCHEMA.md` and `API_SPEC.md` |

> Everything in this document is a proposal for a future implementation phase. Nothing described here has been built yet; V1's existing source files are untouched.

---

## 1. Architectural Summary

V1 was a single hardcoded page with no first-party datastore, three disconnected sources of "webinar dates," and client-side-only admin auth (fully detailed in the prior CTO Audit). V2's architecture exists to fix exactly that, generalized to any number of events:

```
┌─────────────────────────────┐        ┌──────────────────────────┐
│   Public site (Next.js)     │        │  Admin dashboard          │
│   Server Components by      │        │  (Next.js, authenticated) │
│   default, client islands   │        │                           │
│   only where interactive    │        │                           │
└──────────────┬──────────────┘        └─────────────┬─────────────┘
               │                                       │
               └───────────────────┬───────────────────┘
                                    ▼
                     ┌───────────────────────────┐
                     │   API layer (Route         │   auth + RBAC middleware,
                     │   Handlers, REST)           │   zod validation on every
                     │   — see API_SPEC.md         │   boundary
                     └──────────────┬─────────────┘
                                    │
              ┌─────────────────────┼─────────────────────┐
              ▼                     ▼                     ▼
     ┌────────────────┐   ┌──────────────────┐   ┌────────────────────┐
     │  Datastore      │   │  Job queue /      │   │  Object storage     │
     │  (AWS DynamoDB, │   │  scheduler        │   │  (event images,     │
     │  single table)  │   │  (reminders,      │   │  speaker photos)    │
     │  — see          │   │  confirmations,   │   │                     │
     │  DYNAMODB_      │   │  retries)         │   │                     │
     │  SCHEMA.md      │   │                   │   │                     │
     └─────────────────┘   └────────┬─────────┘   └─────────────────────┘
                                     │
                                     ▼
                     ┌───────────────────────────────┐
                     │  Integration adapters           │
                     │  WhatsApp (Interakt) · Email     │
                     │  Meta Pixel/CAPI · GA4/GTM       │
                     │  (future) CRM · AI assistant     │
                     └───────────────────────────────┘
```

## 2. Proposed Folder Structure

This is a target structure for a later implementation phase — presented here to keep `API_SPEC.md` and `DATABASE_SCHEMA.md` consistent with a concrete layout.

> **Updated after Milestone 1 (Core Foundation):** the original draft of this section didn't
> specify where shared types, cross-cutting constants, or environment/runtime configuration
> would live. Milestone 1 built those out; `config/`, `types/`, and `constants/` below are now
> real, existing directories, as are the `lib/` subfolders and flat files listed under it other
> than `db/`, `auth/`, and `integrations/`, which remain planned for Milestones 2–3 (they
> require a real datastore and real session auth to mean anything, both explicitly out of
> Milestone 1's scope). The `app/` tree below is still fully proposed — no route, page, or API
> handler under it has been created yet, since Milestone 1 is documentation/foundation only.

```
config/                            Environment validation, app defaults, feature flags
  env.ts · app.config.ts · feature-flags.ts
types/                             Shared TypeScript types, one file per entity + a barrel
  common.ts · event.ts · registration.ts · speaker.ts · venue.ts · campaign.ts · utm.ts ·
  reminder.ts · attendance.ts · admin-user.ts · site-settings.ts
constants/                         Centralized enums/values — status fields, roles, event
                                    types, validation rules, HTTP/error codes, route paths
app/
  page.tsx                        Home — featured/upcoming events
  events/
    page.tsx                      All published events (listing)
    [slug]/
      page.tsx                    Event landing page (Server Component)
      thank-you/
        page.tsx                  Confirmation, reads ?registrationId=
  admin/
    login/page.tsx
    (dashboard)/
      layout.tsx                  Auth-gated layout, RBAC-aware nav
      page.tsx                    Dashboard home / KPI summary
      events/
        page.tsx                  Event list/manage
        new/page.tsx
        [id]/page.tsx             Edit event
      registrations/
        page.tsx                  Filterable/exportable registration table
      analytics/
        page.tsx                  Funnel + attribution reporting
      settings/
        page.tsx                  Site settings
  api/
    events/
      route.ts                    GET (list), POST (create)
      [id]/route.ts                PUT, DELETE
      slug/[slug]/route.ts         GET (public, by slug)
    register/route.ts              POST (public)
    registrations/
      route.ts                     GET (admin, list/filter)
      [id]/route.ts                 GET (admin, detail)
    auth/
      login/route.ts
      logout/route.ts
    analytics/route.ts             GET (admin)
    settings/route.ts              GET, PUT (admin)
components/
  events/                         EventHero, EventDetails, SpeakerCard,
                                   VenueInfo, RegistrationForm, Countdown
  admin/                          EventForm, RegistrationsTable, SettingsForm,
                                   AnalyticsDashboard
  shared/                         Existing shadcn/ui primitives (retained)
lib/
  utils.ts                        Existing shadcn `cn()` helper (untouched)
  date.ts · timezone.ts · slug.ts · id.ts · logger.ts · validators.ts
                                   Generic utilities — no business logic (Milestone 1)
  errors/                         AppError, ApiError, ValidationError + helpers (Milestone 1)
  validation/                     zod schemas: event, registration, admin-login, settings
                                   (Milestone 1 — schemas only; nothing calls them yet)
  api/                            Response envelope, request-validation pipeline, and
                                   auth/logging/error-handler middleware (Milestone 1 —
                                   no route handlers exist yet to use them)
  db/                             DynamoDB client, key-builders, models, and repository
                                   interfaces (see DYNAMODB_SCHEMA.md) — built in Milestone 2;
                                   repository interfaces have no concrete implementation yet
                                   (that's Milestone 3+)
  auth/                           Session issuance/validation, RBAC checks — planned,
                                   Milestone 1 (Critical Security), builds on lib/api/middleware/auth.ts's
                                   placeholder and lib/db/repositories/admin-user.repository.ts
  integrations/                   Planned, Milestone 2+
    meta/                         Pixel + Conversions API
    whatsapp/                     Interakt adapter
    email/                        Future email provider adapter
    analytics/                    GA4/GTM helpers
docs/                             This documentation set
```

## 3. Route Structure

| Route | Rendering | Auth | Purpose |
|---|---|---|---|
| `/` | Server | Public | Home / featured events |
| `/events` | Server | Public | Listing of published events |
| `/events/:slug` | Server + client island (form) | Public | Event landing page |
| `/events/:slug/thank-you` | Server | Public | Confirmation, reads a registration ID from the query string, not browser storage |
| `/admin/login` | Server | Public | Admin login form |
| `/admin/*` | Server + client islands | Authenticated, RBAC | Dashboard, event/registration/settings management |
| `/api/events`, `/api/events/:id` | — | Public (GET), Admin (POST/PUT/DELETE) | Event CRUD |
| `/api/events/slug/:slug` | — | Public | Public event lookup for rendering |
| `/api/register` | — | Public, rate-limited | Registration submission |
| `/api/registrations*` | — | Admin | Registration reporting |
| `/api/auth/login`, `/api/auth/logout` | — | Public / Authenticated | Session issuance/teardown |
| `/api/analytics` | — | Admin | Funnel/attribution reporting |
| `/api/settings` | — | Admin | Site settings |

## 4. Component Hierarchy (Public Event Page)

V1 hardcoded one page's worth of copy directly into each component. V2's templates are the same conceptual sections, driven by data:

```
EventPage (Server Component, fetches Event by slug)
 ├─ EventHero(event)                headline/schedule sourced from Event, not hardcoded copy
 │   └─ RegistrationForm(event)     client island — fields = base + event.registrationQuestions
 ├─ EventDetails(event)             curriculum/agenda content
 ├─ SpeakerCard(event.speakers)     one or more, sourced from Speaker records
 ├─ VenueInfo(event.venue)          online join info or physical address, same component
 ├─ Testimonials(event | global)    per-event or shared testimonial pool
 ├─ FAQ(event | global)             per-event or shared FAQ pool
 └─ Footer                          shared, includes configurable compliance content (SiteSettings)
```

The same tree renders every event; creating a new Event record is sufficient to produce a working page — no new components, no deploy (directly satisfies PRD FR-1/FR-2 and NFR-6).

## 5. API Layer

The API is a conventional REST layer over Route Handlers (see `API_SPEC.md` for the full contract). Conventions used throughout:

- JSON request/response bodies; consistent envelope: `{ "data": ..., "error": null }` on success, `{ "data": null, "error": { "code": ..., "message": ... } }` on failure.
- Pagination via `?page=&limit=` with `{ "meta": { "page", "limit", "total" } }`.
- All write endpoints validate input server-side with the same zod schemas used for client-side validation (single source of truth for validation rules).
- Public endpoints (`register`, event reads) are rate-limited per IP; admin endpoints require a valid session plus role check.

## 6. Data Flow — Registration Submission

```
Visitor           Event page (client island)        API                Datastore        Queue              Adapters
  │                       │                           │                     │              │                   │
  │──fills form──────────▶│                           │                     │              │                   │
  │                       │──POST /api/register───────▶│                     │              │                   │
  │                       │   { eventId, name, email,  │──validate (zod)     │              │                   │
  │                       │     phone, answers, utm }  │──check capacity     │              │                   │
  │                       │                            │──insert Registration┼─────────────▶│                  │
  │                       │                            │  (idempotency key)  │              │                   │
  │                       │                            │──enqueue Reminder(s)┼──────────────▶│                  │
  │                       │                            │  + Confirmation job │              │──dispatch────────▶│ WhatsApp/Email
  │                       │◀──{ registrationId,         │                     │              │                   │
  │                       │    event summary }──────────│                     │              │                   │
  │◀──redirect to /events/:slug/thank-you?registrationId=…                                                       │
```

This replaces V1's `localStorage`-relay pattern entirely: the confirmation page reads its state from the server (via the registration ID), not from browser storage, so it survives closed tabs, blocked storage, and page reloads.

## 7. Authentication Flow (Admin)

```
Admin           /admin/login          /api/auth/login          Datastore        Session store/cookie
  │                   │                      │                      │                    │
  │──submits──────────▶│                      │                      │                    │
  │                    │──POST credentials───▶│                      │                    │
  │                    │                       │──lookup AdminUser───▶│                    │
  │                    │                       │──verify password hash│                    │
  │                    │                       │──issue session ──────┼───────────────────▶│ httpOnly, Secure,
  │                    │◀──Set-Cookie──────────│                      │                    │ SameSite=Lax
  │◀──redirect to dashboard                    │                      │                    │

Subsequent admin request → middleware reads session cookie → validates against session
store → resolves AdminUser.role → authorizes or rejects (401/403) before the route handler runs.
```

## 8. Registration Flow — see §6 above (Data Flow)

## 9. Admin Flow

```
Login → Dashboard (KPI summary across events)
           ├─ Events → list → create/edit/publish/cancel → immediately live at /events/:slug
           ├─ Registrations → filter by event/date/source → export
           ├─ Analytics → per-event funnel, attribution breakdown
           └─ Settings (Super Admin only) → branding, tracking IDs, admin user management
```

Every write action here is authenticated, role-checked, and audit-logged (PRD FR-19).

## 10. Deployment Architecture

| Concern | Approach |
|---|---|
| Hosting | Vercel (Next.js), consistent with V1 |
| Database | AWS DynamoDB, single table (see DYNAMODB_SCHEMA.md) — first-party, replacing V1's external AWS endpoint and in-memory/file-based routes |
| Queue / scheduling | The `REMINDERSTATUS` GSI2 overload (DYNAMODB_SCHEMA.md §3.3) polled by a scheduled function (Vercel Cron), or a hosted queue (e.g., a managed message queue) if volume warrants — decision deferred to implementation phase, not fixed here |
| Object storage | Vercel Blob or S3-compatible storage for event hero images and speaker photos, replacing ad hoc external image hosts |
| Environments | Separate `dev` / `staging` / `production` databases and environment variable sets; no shared state between them |
| CI/CD | Typecheck, lint, unit/integration tests, and build must pass before merge (replacing V1's disabled build-time checks); deploy on merge to the relevant branch |
| Secrets | Managed exclusively via the hosting platform's environment variable store; a `.env.example` documents every required variable without values |
| Caching | Public event pages use ISR (time-based revalidation) so publishing an event is visible within a bounded, short delay without requiring a full redeploy |

## 11. External Integrations

| Integration | Status | Notes |
|---|---|---|
| Meta Pixel (client) + Conversions API (server) | Existing, retained | Already correctly implemented in V1 (hashed PII, shared event ID for deduplication) |
| Interakt (WhatsApp) | Existing, retained | Becomes one implementation of a generic notification-channel interface |
| Email provider | New | Added behind the same notification-channel interface as WhatsApp |
| Google Analytics 4 / Google Tag Manager | New | Adds a non-Meta measurement channel; GTM also removes the need to hardcode future tracking scripts |
| CRM (future) | Deferred | Consumes the Registration API as a channel adapter; not built in V2 |
| AI assistant (future) | Deferred | Would consume the same public API surface (event availability, registration) as any other client |

## 12. Consistency Notes

- Entity names used above (Event, Registration, Speaker, Venue, Reminder) match `DATABASE_SCHEMA.md` exactly.
- Endpoint paths above match `API_SPEC.md` exactly.
- Milestones that build each layer described here are sequenced in `ROADMAP.md` (Milestones 2–5 in particular).
