# Product Requirements Document — Viir Trading Events Platform (V2)

| | |
|---|---|
| **Document** | PRD.md |
| **Version** | 2.0.0-draft |
| **Status** | Draft — pending stakeholder review |
| **Branch** | `webinar-v2` |
| **Depends on** | Code Quality Audit, CTO/Architecture Audit, CRO/UX Audit (V1, already completed) |
| **Owner** | Product / Engineering |

> This document defines *what* V2 must do and *why*. It intentionally does not prescribe implementation code — see `SYSTEM_ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, and `API_SPEC.md` for the technical design that satisfies these requirements, and `ROADMAP.md` for sequencing.

---

## 1. Vision

Viir Trading currently runs one live webinar funnel hardcoded into a single landing page, with no first-party data ownership, no admin control over what visitors actually see, and no way to run more than one event at a time.

**V2's vision:** turn this into a general-purpose **events platform** — one system of record that can publish, promote, and manage any number of concurrent or recurring **Webinars, Workshops, Investor Awareness Programs, and Offline Events**, each with its own landing page, schedule, speaker(s), venue, and registration flow, without requiring a code change or deployment to launch a new event.

The platform should let a non-technical event manager create a new event in minutes, and let marketing measure exactly which channel, campaign, and ad drove every registration and attendance.

## 2. Business Goals

| Goal | Why it matters |
|---|---|
| Support unlimited concurrent and recurring events | Today's single hardcoded event blocks running more than one campaign at a time |
| Give non-engineers control over event content and schedule | Today's admin panel does not actually control the live site (see V1 CTO Audit) |
| Own registration data first-party | Today registration persistence depends on an external, undocumented system |
| Make every registration attributable to a campaign/channel | Today only Meta-sourced traffic can be attributed |
| Reduce cost-per-qualified-registration | Directly funded by the CRO Audit's findings — trust, clarity, and funnel completeness were identified as leaking conversions |
| Support future monetization (paid events, certificates) | The business intends to expand beyond single free webinars over time |
| Establish a security and compliance baseline appropriate for a SEBI-adjacent financial education business | V1 shipped a hardcoded admin credential and no RBAC — unacceptable at scale |

## 3. Success Metrics

| Metric | Definition | V2 Target |
|---|---|---|
| Time to launch a new event | From admin login to a live, registerable event page | < 10 minutes, no deploy required |
| Registration data durability | % of submitted registrations persisted server-side with no reliance on browser storage | 100% |
| Admin-to-visitor consistency | % of admin-configured event data (dates, capacity, speaker) reflected on the live page | 100% (V1: effectively 0%, see CTO Audit) |
| Attribution coverage | % of registrations with a resolvable UTM/campaign source | ≥ 95% |
| Show-up rate | Attendance ÷ Registrations, per event | Establish baseline in V2, then improve via reminders/calendar-add |
| Admin action audit coverage | % of admin create/update/delete actions logged | 100% |
| Core Web Vitals (event pages) | LCP, CLS, INP on mobile | LCP < 2.5s, CLS < 0.1, INP < 200ms |
| Critical/High security findings | Per a follow-up security review after Milestone 1 | 0 |
| Concurrent live events supported | Distinct published events at once | Unlimited (bounded only by data, not code) |

## 4. User Personas

| Persona | Role | Primary needs |
|---|---|---|
| **Prospective Registrant** | Cold or warm traffic from Meta Ads, Google Ads, WhatsApp, organic, referral | Fast clarity on what the event is, when it is, and what they get; low-friction registration; trust that their data and time are respected |
| **Registered Attendee** | Has registered, awaiting or attending the event | Reliable confirmation, reminders, and joining instructions; a smooth path to the actual session |
| **Event Manager (Admin)** | Non-technical staff who runs day-to-day events | Create/edit/publish/cancel events, manage speakers and venues, view registrations, without needing an engineer |
| **Marketing Analyst (Admin)** | Runs ad campaigns and measures performance | UTM/campaign attribution, funnel and conversion reporting, exportable registration data |
| **Super Admin** | Technical/business owner | Full control including site settings, admin user management, security-sensitive configuration |
| **Speaker/Host** | Content contributor, not necessarily a system user in V2 | Accurate, up-to-date bio and credentials represented on every event they're assigned to |

## 5. Functional Requirements

### Event Management
- **FR-1** Admins can create, edit, publish, unpublish, and cancel an Event of any supported type (Webinar, Workshop, Investor Awareness Program, Offline Event, and future types added without a schema migration — see `DATABASE_SCHEMA.md` §Event Type extensibility).
- **FR-2** Each Event has its own public landing page addressable by a unique slug (`/events/:slug`).
- **FR-3** An Event can be assigned one or more Speakers and exactly one Venue (physical, online, or hybrid).
- **FR-4** An Event can define its own set of additional registration questions (e.g., "Do you have a Demat account?" for a webinar, "Which sector interests you?" for an Investor Awareness Program) without requiring a code change.
- **FR-5** An Event can define an optional capacity; the system must track remaining capacity and support closing registration automatically when full.
- **FR-6** Recurring events are represented as multiple linked Event records (a shared `seriesId`) so each occurrence has its own schedule, capacity, and registrations, while still being reportable as one series.
- **FR-7** Offline Events support physical venue details (address, city, map link) in addition to (or instead of) an online join link.

### Registration
- **FR-8** A visitor can register for a published, open Event by submitting name, email, phone, and any event-specific questions defined via FR-4.
- **FR-9** Registration is persisted server-side at submission time; no part of the registration record's durability depends on browser local storage.
- **FR-10** Duplicate submissions (double-click, retry, resubmission) are deduplicated via an idempotency mechanism.
- **FR-11** Every registration captures attribution data (UTM parameters, referrer, ad click IDs) when present.
- **FR-12** On successful registration, the visitor sees a confirmation that includes the specific event, date/time, and next steps, and can add the event to their calendar.
- **FR-13** Registration triggers scheduled reminder(s) prior to the event via at least one channel (WhatsApp today; email and others are additive).

### Admin Dashboard
- **FR-14** Admins authenticate via a real server-side login; there is no client-side-only credential check.
- **FR-15** Admin capabilities are role-gated (Super Admin, Event Manager, Marketing Analyst — see §4).
- **FR-16** Admins can view, filter, search, and export the registration list per event.
- **FR-17** Admins can view a funnel/analytics summary per event and across events.
- **FR-18** Admins can manage site-wide settings (branding defaults, tracking IDs, contact info) from the dashboard.
- **FR-19** Security-sensitive admin actions (event publish/cancel, settings changes, admin user changes) are audit-logged with actor, timestamp, and before/after values.

### Multi-Event Support
- **FR-20** The system supports any number of concurrent published events without degradation.
- **FR-21** The public site can present a listing of all upcoming events (`/events`) in addition to individual event pages.
- **FR-22** Adding a new Event Type (beyond Webinar/Workshop/Investor Awareness Program/Offline Event) must be possible via configuration/data, not a code deployment, wherever practical.

### Notifications
- **FR-23** The system can send registration confirmations and pre-event reminders via WhatsApp (existing integration) and is designed to add email without architectural rework.
- **FR-24** Reminder scheduling is derived from the Event's start time and is not hardcoded per event.

## 6. Non-Functional Requirements

| ID | Requirement |
|---|---|
| NFR-1 | **Security:** No credential, secret, or API key may appear in client-shipped code. All admin routes require an authenticated, role-checked session. |
| NFR-2 | **Availability:** Public event pages must degrade gracefully (cached/stale content acceptable) if the API layer is briefly unavailable, rather than showing a hard error. |
| NFR-3 | **Scalability:** The data model and API must support at minimum 100,000 monthly visitors and 10,000 monthly registrations without architectural change (see CTO Audit §11 for current-state baseline). |
| NFR-4 | **Performance:** Public event pages meet the Core Web Vitals targets in §3 on mobile networks. |
| NFR-5 | **Accessibility:** Public-facing templates meet WCAG 2.1 AA for the registration flow specifically (labels, focus states, color contrast, keyboard operability). |
| NFR-6 | **Maintainability:** Adding a new Event Type, registration question, or landing-page section must not require touching more than one well-defined extension point. |
| NFR-7 | **Auditability:** All admin write actions are logged and retrievable for at least 12 months. |
| NFR-8 | **Data integrity:** Registration and Event data lives in a durable, first-party datastore — not in-memory, not the filesystem of a serverless function, not browser storage. |
| NFR-9 | **Compliance:** Any event of type Investor Awareness Program or Webinar carrying financial-education content must be able to display a configurable compliance/disclaimer block without a code change. |
| NFR-10 | **Internationalization readiness:** Timezone handling must be explicit and correct per event (no assumption that admin and attendee share a timezone). |

## 7. User Stories

**Prospective Registrant**
- US-1: As a prospective registrant, I want to see what the event is, when it is, and what I get from attending within the first screen, so I can decide quickly whether to register.
- US-2: As a prospective registrant, I want my registration to succeed even if I close the tab immediately after submitting, so I don't lose my seat.
- US-3: As a prospective registrant, I want to add the event to my calendar and know exactly which date/time I registered for, so I don't miss it.

**Event Manager**
- US-4: As an event manager, I want to create a new event with its own date, speaker, and venue, and have it go live at a slug immediately, so I don't need engineering help to run a campaign.
- US-5: As an event manager, I want to add a qualifying question specific to this event type, so I can segment leads without asking engineering to change the form.
- US-6: As an event manager, I want to see how many people have registered and how many seats remain, so I can decide whether to open more capacity or close registration.

**Marketing Analyst**
- US-7: As a marketing analyst, I want every registration tagged with its UTM source/medium/campaign, so I can report cost-per-registration by channel.
- US-8: As a marketing analyst, I want a funnel view (page views → registrations → attendance) per event, so I can identify where a specific campaign underperforms.

**Super Admin**
- US-9: As a super admin, I want every admin's actions logged, so I can audit who changed what and when.
- US-10: As a super admin, I want to manage which admins have which role, so access is limited to what each person's job requires.

## 8. Registration Flow (Functional Description)

1. Visitor lands on `/events/:slug`, sees event details rendered from the Event record (title, schedule, speaker, venue, capacity remaining, custom trust/compliance content).
2. Visitor submits the registration form. The form is generated from the Event's base fields (name, email, phone) plus any event-specific questions (FR-4).
3. The submission is sent directly to the registration API (no client-side relay through a second page — see `SYSTEM_ARCHITECTURE.md` for the flow this replaces).
4. The server validates input, checks capacity, applies the idempotency key, persists the Registration, and captures attribution data.
5. The server schedules reminder(s) and a confirmation message.
6. The visitor is shown a confirmation referencing the specific event/date/time and an "add to calendar" action — sourced from the server response, not re-derived from browser storage.
7. Confirmation and reminder delivery (WhatsApp today) happens asynchronously and does not block the visitor's confirmation experience.

*(Full technical sequence, including the API contract, is in `SYSTEM_ARCHITECTURE.md` §Registration Flow and `API_SPEC.md` §`POST /register`.)*

## 9. Admin Flow (Functional Description)

1. Admin logs in via a real authenticated session (FR-14).
2. Admin lands on a dashboard summarizing upcoming events and headline metrics.
3. Admin creates or edits an Event: title, type, schedule, speaker(s), venue, capacity, custom questions, compliance content.
4. Publishing an Event immediately makes it live at its public slug — no separate "sync" step, no disconnect between what the admin configured and what visitors see (directly fixing the V1 CTO Audit's largest architectural finding).
5. Admin reviews registrations per event: filter, search, export.
6. Admin (Marketing Analyst role or above) reviews analytics: funnel, source attribution, attendance.
7. Super Admin manages site settings and other admin users' roles.

## 10. Future Multi-Event Support (Design Principles)

- **Event Type is data, not code.** New types are added to a type registry, not a new route or component tree, wherever practical (see `DATABASE_SCHEMA.md` §Event Type extensibility).
- **Every event is independently addressable, schedulable, and reportable** — running five events at once is the normal case, not a special one.
- **Recurring events are a reporting relationship (`seriesId`), not a special code path** — each occurrence is a normal Event.
- **Registration questions are configuration, not schema.** Event-specific qualifying questions live in a structured field on the Event, answered into a structured field on the Registration (see `DATABASE_SCHEMA.md`).
- **Venues generalize online and offline** the same way — a Venue is either virtual (platform + join URL) or physical (address) or both (hybrid).
- **Landing pages are templated, not hand-built per event.** A new event reuses the same component tree, populated from data (see `SYSTEM_ARCHITECTURE.md` §Component Hierarchy).

## 11. Analytics Requirements

- Every registration must carry attribution: UTM parameters, referrer, and (where available) Meta/Google click identifiers.
- The platform must report, per event and in aggregate: page views, registration starts, completed registrations, conversion rate, attendance, show-up rate, and source/campaign breakdown.
- Analytics must integrate with the existing Meta Pixel/Conversions API pipeline and be extensible to Google Analytics 4 and Google Tag Manager without re-architecture.
- Analytics data must be exportable (at minimum CSV) for use in external BI tools.
- Retention: raw event/attribution data retained at minimum 12 months.

## 12. SEO Requirements

- Every Event page generates unique metadata (title, description, canonical URL, Open Graph and Twitter card data) derived from the Event record — no shared/generic metadata across events.
- Every Event page emits `Event` structured data (JSON-LD); pages with an FAQ section emit `FAQPage` structured data.
- A sitemap is generated dynamically and includes all published Event pages, excluding cancelled/draft events.
- `robots.txt` explicitly disallows admin routes.
- Heading hierarchy (one `h1` per page, logical nesting) is enforced by the shared template, not left to per-event authoring.

## 13. Security Requirements

- No admin credential, API key, or secret may be present in any client-shipped bundle (directly remediates the V1 Critical finding).
- All admin routes authenticate via a server-verified session (not a client-side boolean) and enforce role-based authorization.
- Passwords are stored using a strong one-way hash (never plaintext or reversible encryption).
- Public write endpoints (registration, future contact forms) are rate-limited per IP/session and validate all input server-side, independent of any client-side validation.
- All admin write actions are audit-logged (actor, action, timestamp, before/after state).
- Environment variables and secrets are managed exclusively via the deployment platform's secret store, never committed to source control.
- Session cookies are `httpOnly`, `Secure`, and scoped with an appropriate `SameSite` policy.

## 14. Acceptance Criteria (V2 Definition of Done)

- [ ] An Event Manager can create, publish, and later cancel an Event entirely through the admin dashboard, with zero engineering involvement.
- [ ] A visitor's registration is durably persisted server-side even if their browser tab closes immediately after submission.
- [ ] Two or more Events can be live and accepting registrations simultaneously.
- [ ] Every registration in a fresh test carries resolvable UTM attribution when the referring link included UTM parameters.
- [ ] No hardcoded credentials or secrets exist anywhere in the client bundle or source tree.
- [ ] Admin actions require authentication and enforce role restrictions (verified by attempting a restricted action as a lower-privileged role).
- [ ] Each Event page has unique, correct metadata and passes structured-data validation.
- [ ] Core Web Vitals targets (§3) are met on a representative Event page.
- [ ] A follow-up security review finds zero Critical or High findings carried over from the V1 audits.
