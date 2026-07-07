# API Specification — Viir Trading Events Platform (V2)

| | |
|---|---|
| **Document** | API_SPEC.md |
| **Version** | 2.0.0-draft |
| **Status** | Draft — specification only, no routes implemented |
| **Depends on** | `DATABASE_SCHEMA.md` (entities/fields), `SYSTEM_ARCHITECTURE.md` (routing/auth flow) |

> This document specifies the contract each endpoint must fulfil. It contains illustrative JSON examples for documentation purposes only — no route handlers have been implemented.

---

## Conventions

- **Base path:** `/api`
- **Format:** JSON request and response bodies.
- **Envelope:** success → `{ "data": ..., "error": null }`; failure → `{ "data": null, "error": { "code": "...", "message": "..." } }`.
- **Pagination:** `?page=1&limit=20` (defaults shown); paginated responses include `"meta": { "page", "limit", "total" }`.
- **Auth:** admin endpoints require a valid session cookie (see `SYSTEM_ARCHITECTURE.md` §7) and are additionally role-checked per endpoint below.
- **Validation:** every write endpoint validates the request body server-side against the same schema used for client-side form validation — client validation is a UX convenience, never the security boundary.
- **Rate limiting:** all public write endpoints are rate-limited per IP (exact thresholds are an implementation-phase decision; the requirement itself is fixed per `PRD.md` §13).

---

## Events

### `GET /events`

**Purpose:** List published events for the public site, or all events (any status) for an authenticated admin.

**Request (query params):**
| Param | Type | Notes |
|---|---|---|
| `status` | string | Public callers are restricted to `published`; admins may pass `draft`, `cancelled`, `completed` |
| `type` | string | filter by `event_types.key` |
| `upcoming` | boolean | if `true`, filters `starts_at >= now()` |
| `page`, `limit` | integer | pagination |

**Response `200`:**
```json
{
  "data": {
    "events": [
      {
        "id": "uuid",
        "slug": "free-stock-market-webinar-jul-2026",
        "title": "Free Stock Market Webinar",
        "eventType": "webinar",
        "startsAt": "2026-07-20T06:00:00Z",
        "timezone": "Asia/Kolkata",
        "capacity": 500,
        "registrationCount": 214,
        "status": "published",
        "heroImageUrl": "https://.../hero.jpg"
      }
    ]
  },
  "meta": { "page": 1, "limit": 20, "total": 3 },
  "error": null
}
```

**Validation:** query params are type-checked; invalid `status`/`type` values return `400`.
**Authentication:** public (returns `published` only); admin session unlocks all statuses.
**Error responses:** `400` invalid query params · `500` unexpected server error.

---

### `GET /events/slug/:slug`

> **Correction made during Milestone 1 (Core Foundation) implementation:** originally written
> below as `GET /events/:slug`. Next.js App Router route handlers cannot have two sibling
> dynamic segments with different param names at the same path level (`[id]` and `[slug]` both
> under `/api/events/`) — so the public slug lookup is namespaced under `/events/slug/:slug`,
> distinct from the admin `/events/:id` operations below. See `SYSTEM_ARCHITECTURE.md` §2 for
> the corresponding file path (`api/events/slug/[slug]/route.ts`).

**Purpose:** Fetch a single event's full public detail for rendering its landing page.

**Request:** path param `slug`.

**Response `200`:**
```json
{
  "data": {
    "id": "uuid",
    "slug": "free-stock-market-webinar-jul-2026",
    "title": "Free Stock Market Webinar",
    "eventType": "webinar",
    "description": "...",
    "startsAt": "2026-07-20T06:00:00Z",
    "endsAt": "2026-07-20T07:30:00Z",
    "timezone": "Asia/Kolkata",
    "capacity": 500,
    "registrationCount": 214,
    "seatsRemaining": 286,
    "isFree": true,
    "speakers": [{ "id": "uuid", "name": "Viiresh", "bio": "...", "credentials": ["NISM Certified"] }],
    "venue": { "type": "online", "platform": "zoom" },
    "registrationQuestions": [
      { "id": "hasDemat", "label": "Do you have an Angel One Demat Account?", "type": "boolean", "required": true }
    ],
    "metaTitle": "...",
    "metaDescription": "..."
  },
  "error": null
}
```

**Validation:** `slug` must match an existing event; `join_url` and other sensitive venue fields are only included once the caller is registered or the field is explicitly public (implementation-phase decision).
**Authentication:** public for `published` events; admin session required to preview a `draft` event by slug.
**Error responses:** `404` no event with that slug · `410` event `cancelled` (returned with a body indicating cancellation, so the frontend can show a friendly message).

---

### `POST /events`

**Purpose:** Create a new event.

**Request:**
```json
{
  "title": "Investor Awareness Program — Bengaluru",
  "eventTypeKey": "investor_awareness_program",
  "description": "...",
  "startsAt": "2026-08-10T09:00:00Z",
  "endsAt": "2026-08-10T12:00:00Z",
  "timezone": "Asia/Kolkata",
  "capacity": 150,
  "venueId": "uuid",
  "speakerIds": ["uuid"],
  "registrationQuestions": [
    { "id": "sectorInterest", "label": "Which sector interests you most?", "type": "text", "required": false }
  ],
  "isFree": true
}
```

**Response `201`:** the created event, same shape as `GET /events/slug/:slug`, with `status: "draft"`.

**Validation:** `title`, `eventTypeKey`, `startsAt`, `timezone` required; `startsAt` must be in the future for new events; `eventTypeKey` must exist in `event_types`; slug is server-generated from `title` with a uniqueness check (and de-duplicated with a suffix if needed).
**Authentication:** admin session, role `event_manager` or above.
**Error responses:** `400` validation failure · `401` no session · `403` insufficient role · `409` generated slug collision unresolved.

---

### `PUT /events/:id`

**Purpose:** Update an existing event (including publishing/cancelling via `status`).

**Request:** partial body of any updatable `Event` fields, e.g. `{ "status": "published" }` or a full edit payload.

**Response `200`:** the updated event.

**Validation:** same field-level rules as `POST /events`; transition rules enforced (e.g., a `completed` event cannot be moved back to `draft`).
**Authentication:** admin session, role `event_manager` or above; changing `registrationQuestions` after registrations exist requires additive-only changes (existing responses must remain interpretable) — enforced server-side.
**Error responses:** `400` invalid transition or field value · `401`/`403` as above · `404` no such event.

---

### `DELETE /events/:id`

**Purpose:** Remove an event. Implemented as a soft delete (`status = "cancelled"`) per `DATABASE_SCHEMA.md` design decision #3 — registrations and reporting history are preserved.

**Response `200`:** `{ "data": { "id": "uuid", "status": "cancelled" }, "error": null }`.

**Validation:** an event with `status: completed` cannot be deleted, only archived (implementation-phase nuance).
**Authentication:** admin session, role `event_manager` or above.
**Error responses:** `401`/`403` as above · `404` no such event · `409` event already cancelled.

---

## Registrations

### `POST /register`

**Purpose:** Public registration submission — the single most business-critical endpoint on the platform.

**Request:**
```json
{
  "eventId": "uuid",
  "idempotencyKey": "client-generated-uuid",
  "name": "Priya Sharma",
  "email": "priya@example.com",
  "phone": "9876543210",
  "city": "Mumbai",
  "answers": { "hasDemat": true },
  "utm": {
    "utmSource": "facebook",
    "utmMedium": "cpc",
    "utmCampaign": "jul-2026-webinar",
    "fbp": "...",
    "fbc": "..."
  }
}
```

**Response `201`:**
```json
{
  "data": {
    "registrationId": "uuid",
    "status": "registered",
    "event": {
      "slug": "free-stock-market-webinar-jul-2026",
      "title": "Free Stock Market Webinar",
      "startsAt": "2026-07-20T06:00:00Z",
      "timezone": "Asia/Kolkata"
    }
  },
  "error": null
}
```

**Validation:** all fields validated server-side (name/email/phone format, required `answers` per the event's `registrationQuestions`); event must be `published` and not full (`registrationCount < capacity`, if capacity is set); `idempotencyKey` is checked against existing registrations — a repeat submission with the same key returns the original `201`/`200` result rather than creating a duplicate.
**Authentication:** public, rate-limited per IP.
**Error responses:** `400` validation failure · `404` no such event · `409` event at capacity · `410` event not open for registration (draft/cancelled/completed) · `429` rate limit exceeded.

**Side effects (async, do not block the response):** schedule `Reminder` row(s) derived from `Event.startsAt`; dispatch a confirmation via the notification-channel adapters (WhatsApp today).

---

### `GET /registrations`

**Purpose:** Admin listing/filtering/export of registrations.

**Request (query params):** `eventId`, `status`, `dateFrom`, `dateTo`, `source` (campaign/UTM), `page`, `limit`, `format=csv` (for export).

**Response `200`:** paginated array of registrations (fields per `DATABASE_SCHEMA.md`'s `Registration` entity), or a CSV stream when `format=csv`.

**Validation:** query params type-checked; `format=csv` bypasses pagination and streams the full filtered set (implementation-phase decision on a reasonable row cap).
**Authentication:** admin session, role `marketing_analyst` or above.
**Error responses:** `400` invalid filters · `401`/`403` as above.

---

### `GET /registrations/:id`

**Purpose:** Admin detail view of a single registration (full record, including UTM/attribution and attendance status).

**Response `200`:** full `Registration` record joined with `UTM`, `Campaign`, and `Attendance` if present.

**Authentication:** admin session, role `marketing_analyst` or above.
**Error responses:** `401`/`403` as above · `404` no such registration.

---

## Admin

> **Correction made during Milestone 1 (Core Foundation) implementation:** these two endpoints
> are namespaced under `/api/auth/*`, matching `SYSTEM_ARCHITECTURE.md`'s folder structure
> (`api/auth/login/route.ts`, `api/auth/logout/route.ts`), rather than living directly at
> `/api/login` as originally written below.
>
> **Implemented in Milestone 4 (Authentication & Admin Foundation).** Two cookies are involved,
> both scoped `Path=/`, `SameSite=Lax`, and `Secure` in production: `admin_session` (`HttpOnly`
> — the actual credential) and `admin_csrf` (readable by client JS — see below). Every
> state-changing request (anything but `GET`/`HEAD`/`OPTIONS`) to any authenticated endpoint
> must echo the `admin_csrf` cookie's value back via an `X-CSRF-Token` header, or it's rejected
> with `403` — the double-submit CSRF pattern, verified server-side against the value stored on
> the session record (not just cookie-equals-header).

### `POST /auth/login`

**Purpose:** Authenticate an admin user and issue a session. The only unauthenticated admin endpoint.

**Request:**
```json
{ "email": "admin@viirtrading.com", "password": "..." }
```

**Response `201`:** `{ "data": { "admin": { "id": "uuid", "name": "...", "email": "...", "role": "event_manager", ... }, "sessionId": "...", "expiresAt": "2026-07-07T18:00:00.000Z" }, "error": null }`, with `Set-Cookie` headers for both `admin_session` and `admin_csrf`. `admin.passwordHash` is never present anywhere in this response — see `lib/db/models/admin-user.model.ts`.

**Validation:** valid email format; password required (schema-level minimum length only — the real check is the stored hash comparison).
**Authentication:** none required to call.
**Rate limiting:** IP-based (`LOGIN_RATE_LIMIT.MAX_ATTEMPTS_PER_IP` per 15-minute window) checked before any credential lookup, and per-account lockout (`ACCOUNT_LOCKOUT.MAX_FAILED_ATTEMPTS`) tracked independently — see `constants/auth.ts`.
**Error responses:** `401` invalid credentials (deliberately identical message whether the email doesn't exist or the password is wrong — see `AuthService.login`'s enumeration-timing note) · `403` account currently locked or disabled · `429` IP-level rate limit exceeded.

---

### `POST /auth/logout`

**Purpose:** Invalidate the current admin session and clear both auth cookies.

**Response `200`:** `{ "data": { "loggedOut": true }, "error": null }`.

**Authentication:** none required to call — deliberately: logging out with an already-expired, already-revoked, or entirely absent session cookie still returns `200` and clears cookies, rather than erroring. See `dynamodb-session.repository.ts`'s `revoke()`.
**Error responses:** none beyond the standard `500` for an unexpected failure.

---

### `GET /auth/session`

**Purpose:** Lightweight "am I logged in" check — added in Milestone 4, not in the original draft of this document.

**Response `200`:** `{ "data": { "sessionId": "...", "adminUserId": "...", "role": "event_manager", "expiresAt": "..." }, "error": null }`.

**Authentication:** valid session required.
**Error responses:** `401` if there's no session cookie, or the session is invalid/expired/revoked/idle-timed-out — a missing session is a `401`, never a `200` with `{ authenticated: false }`, for consistency with every other protected endpoint's error shape.

---

### `GET /admin/me`

**Purpose:** The authenticated admin's own profile — a future admin UI's bootstrap call. Added in Milestone 4.

**Response `200`:** the full `AdminUser` record (never including `passwordHash`).

**Authentication:** valid session required; no minimum role beyond "is a logged-in admin."
**Error responses:** `401` as above · `404` in the rare case the session is valid but the admin record has since been deleted.

---

## Analytics

### `GET /analytics`

**Purpose:** Funnel and attribution reporting, per event or aggregated.

**Request (query params):** `eventId` (optional — omit for cross-event rollup), `dateFrom`, `dateTo`.

**Response `200`:**
```json
{
  "data": {
    "registrations": 214,
    "attendance": 138,
    "showUpRate": 0.645,
    "bySource": [
      { "utmSource": "facebook", "utmCampaign": "jul-2026-webinar", "registrations": 180 },
      { "utmSource": "organic", "utmCampaign": null, "registrations": 34 }
    ]
  },
  "error": null
}
```

**Validation:** `eventId`, if present, must reference an existing event; date range validated as a proper interval.
**Authentication:** admin session, role `marketing_analyst` or above.
**Error responses:** `400` invalid date range · `401`/`403` as above · `404` `eventId` not found.

---

## Settings

### `GET /settings`

**Purpose:** Retrieve site-wide settings for the admin settings screen. (Any subset of these values needed by the public site — e.g., a default tracking ID — is read server-side at render time, not fetched by the public client via this endpoint.)

**Response `200`:** the `SiteSettings` record as defined in `DATABASE_SCHEMA.md`.

**Authentication:** admin session, role `super_admin` (settings include tracking IDs and compliance text, treated as sensitive-to-change even though not secret-to-read).
**Error responses:** `401`/`403` as above.

---

### `PUT /settings`

**Purpose:** Update site-wide settings.

**Request:** partial body of any updatable `SiteSettings` field.

**Response `200`:** the updated record.

**Validation:** URL fields validated as well-formed URLs; `defaultTimezone` validated as a real IANA timezone name.
**Authentication:** admin session, role `super_admin` only.
**Error responses:** `400` validation failure · `401`/`403` as above.

---

## Endpoints Deferred Beyond V2 (Noted for Consistency, Not Specified Here)

Per `DATABASE_SCHEMA.md`, `Speaker`, `Venue`, `Reminder`, and `Attendance` are modeled entities in V2's schema but are managed in V2 only as nested fields on the `Event` endpoints above (e.g., `speakerIds` on `POST /events`), not as independent CRUD resources. Dedicated `/speakers`, `/venues`, `/reminders`, and `/attendance` endpoints are natural additions once the admin dashboard needs to manage a large, reusable speaker/venue roster independently of any one event — deferred to a milestone after V2's initial release (see `ROADMAP.md`).

## Consistency Notes

- All field names in request/response examples match `DATABASE_SCHEMA.md` (camelCase in JSON payloads, snake_case in storage — a standard, explicit serialization boundary).
- Role names (`super_admin`, `event_manager`, `marketing_analyst`, `viewer`) match `AdminUser.role` in `DATABASE_SCHEMA.md` and the personas in `PRD.md` §4.
- The registration payload's `answers` object matches `Event.registration_questions` / `Registration.custom_field_responses` exactly, per `PRD.md` §10's "configuration, not schema" principle.
