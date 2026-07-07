# Database Schema — Viir Trading Events Platform (V2)

| | |
|---|---|
| **Document** | DATABASE_SCHEMA.md |
| **Version** | 2.0.0-draft |
| **Status** | **Superseded — kept for historical/conceptual reference only** |
| **Depends on** | `PRD.md`, referenced by `API_SPEC.md` and `SYSTEM_ARCHITECTURE.md` |

> **Superseded in Milestone 2 (DynamoDB Data Layer):** the platform's production datastore is AWS DynamoDB, not the relational/Postgres design below. The physical schema in this document is no longer being implemented — see `DYNAMODB_SCHEMA.md` for the authoritative, actually-built data layer. This document is kept because its entity list, field semantics, and relationship reasoning (what an Event *is*, what a Registration *needs*, why Speaker/Venue/Campaign exist) are still conceptually correct and were the direct input to `DYNAMODB_SCHEMA.md`'s design — only the physical storage model changed, not the underlying domain model. Read this for *why* an entity looks the way it does; read `DYNAMODB_SCHEMA.md` for how it's actually stored and queried.
>
> This is a logical schema for planning purposes. No migration, ORM model, or database has been created. Types are given as generic SQL types (Postgres-flavored) since this was written when the target datastore was assumed to be a managed relational database.

---

## Design Decisions Carried Through Every Entity

1. **UUID primary keys** (`uuid`, generated server-side) instead of sequential integers, so IDs are safe to expose in public URLs (`/events/:slug` uses a human slug, not the ID, but the ID remains internal-safe regardless).
2. **`created_at` / `updated_at` timestamps** on every entity for auditability.
3. **Soft deletion preferred over hard deletion** for anything with historical/reporting value (`Event`, `Registration`) via a `status` field rather than row removal — directly avoids V1's pattern of silently losing data.
4. **Event Type extensibility:** rather than a hardcoded enum that requires a migration to add "Retreat" or "Bootcamp" next year, `Event.event_type` references an `event_types` lookup table. Adding a new type is an `INSERT`, not a migration.
5. **Custom registration questions as structured JSON**, not per-question columns — an Investor Awareness Program and a Webinar can each define their own qualifying questions without a schema change.

---

## Entity: `event_types` (supporting lookup table)

| Field | Type | Constraints |
|---|---|---|
| `id` | `uuid` | PK |
| `key` | `text` | unique, e.g. `webinar`, `workshop`, `investor_awareness_program`, `offline_event` |
| `label` | `text` | display name |
| `default_registration_questions` | `jsonb` | default question set new events of this type start with |
| `created_at` | `timestamptz` | not null |

**Why it exists:** satisfies PRD FR-1/FR-22 ("new Event Type without a code deployment") without breaking the "minimum entities" list — it is a lookup detail of `Event`, not a new top-level business entity.

---

## Entity: `Event`

| Field | Type | Constraints |
|---|---|---|
| `id` | `uuid` | PK |
| `slug` | `text` | unique, indexed — public URL identifier |
| `title` | `text` | not null |
| `short_description` | `text` | nullable |
| `description` | `text` | nullable, long-form/rich content |
| `event_type_id` | `uuid` | FK → `event_types.id`, not null |
| `series_id` | `uuid` | nullable, self-referential grouping for recurring events (see below) |
| `venue_id` | `uuid` | FK → `Venue.id`, nullable (an event may be announced before a venue is assigned) |
| `starts_at` | `timestamptz` | not null |
| `ends_at` | `timestamptz` | nullable |
| `timezone` | `text` | IANA timezone name, not null — avoids V1's admin/attendee timezone-mismatch bug |
| `capacity` | `integer` | nullable = unlimited |
| `registration_count` | `integer` | denormalized counter, maintained by the registration write path |
| `status` | `text` | enum: `draft`, `published`, `cancelled`, `completed` |
| `is_free` | `boolean` | default `true` |
| `price_amount` | `numeric(10,2)` | nullable |
| `price_currency` | `text` | nullable, ISO 4217, e.g. `INR` |
| `registration_questions` | `jsonb` | array of `{ id, label, type, required, options }` — event-specific qualifying questions |
| `hero_image_url` | `text` | nullable |
| `meta_title` | `text` | nullable, SEO override |
| `meta_description` | `text` | nullable, SEO override |
| `created_by_admin_id` | `uuid` | FK → `AdminUser.id` |
| `created_at` / `updated_at` | `timestamptz` | not null |

**Relationships**
- `Event` 1—* `Registration`
- `Event` *—* `Speaker` via join table `event_speakers (event_id, speaker_id, role)`
- `Event` *—1 `Venue`
- `Event` 1—* `Reminder`
- `Event` 1—* `Attendance` (via `Registration`)
- `Event` *—1 `event_types`

**Indexes**
- Unique index on `slug`
- Index on `(status, starts_at)` — powers the public "upcoming events" listing
- Index on `series_id` — powers recurring-series rollup reporting
- Index on `event_type_id`

**Future scalability considerations**
- If the catalog grows into hundreds of concurrent events, consider a materialized view for the public listing query rather than querying `Event` directly.
- `registration_count` is denormalized for read performance; it must be maintained transactionally alongside `Registration` inserts/cancellations, or recomputed on a schedule if eventual consistency is acceptable.
- A `Certificate`-issuing feature (deferred, see `ROADMAP.md`) would hang off `Attendance`, not `Event`, and requires no change to this table.

---

## Entity: `Registration`

| Field | Type | Constraints |
|---|---|---|
| `id` | `uuid` | PK |
| `event_id` | `uuid` | FK → `Event.id`, not null |
| `name` | `text` | not null |
| `email` | `text` | not null |
| `phone` | `text` | not null |
| `city` | `text` | nullable |
| `custom_field_responses` | `jsonb` | answers keyed by the `id`s defined in `Event.registration_questions` |
| `utm_id` | `uuid` | FK → `UTM.id`, nullable |
| `campaign_id` | `uuid` | FK → `Campaign.id`, nullable |
| `idempotency_key` | `text` | unique, not null — derived client-side, prevents duplicate submissions |
| `status` | `text` | enum: `registered`, `confirmed`, `cancelled`, `attended`, `no_show` |
| `ip_address` | `inet` | nullable, abuse/rate-limit auditing |
| `registered_at` | `timestamptz` | not null, default now |
| `updated_at` | `timestamptz` | not null |

**Relationships**
- `Registration` *—1 `Event`
- `Registration` *—1 `UTM` (nullable)
- `Registration` *—1 `Campaign` (nullable)
- `Registration` 1—1 `Attendance` (nullable until the event occurs)
- `Registration` 1—* `Reminder`

**Indexes**
- Unique index on `idempotency_key`
- Index on `event_id`
- Index on `email` — supports "has this person registered before" lookups
- Index on `(event_id, status)` — powers admin filtering/export

**Future scalability considerations**
- At high volume, a separate `Lead`/`Contact` entity (one row per person, many `Registration`s) becomes worthwhile for cross-event CRM-style deduplication and a unified "has this person attended before" view. Deferred from V2's minimum scope; `email` + `phone` indexing is the interim de-duplication strategy.
- `custom_field_responses` as JSONB trades some query performance for schema flexibility; if a specific custom question becomes reportable at scale, promote it to an indexed generated column rather than restructuring the table.

---

## Entity: `Speaker`

| Field | Type | Constraints |
|---|---|---|
| `id` | `uuid` | PK |
| `name` | `text` | not null |
| `bio` | `text` | nullable |
| `credentials` | `jsonb` | array of strings, e.g. `["NISM Certified", "13+ years trading experience"]` |
| `photo_url` | `text` | nullable |
| `social_links` | `jsonb` | `{ linkedin, twitter, instagram, ... }` |
| `created_at` / `updated_at` | `timestamptz` | not null |

**Relationships:** *—* `Event` via `event_speakers`.

**Indexes:** none beyond PK required at V2 scale; add a text-search index on `name` if the roster grows large enough to need admin search.

**Future scalability considerations:** if speakers become system users (e.g., self-service bio editing), this entity would gain an optional `admin_user_id` FK rather than being restructured.

---

## Entity: `Venue`

| Field | Type | Constraints |
|---|---|---|
| `id` | `uuid` | PK |
| `name` | `text` | not null |
| `type` | `text` | enum: `online`, `physical`, `hybrid` |
| `platform` | `text` | nullable, e.g. `zoom`, `youtube_live`, `google_meet` — required if `type` includes online |
| `join_url` | `text` | nullable |
| `address_line` | `text` | nullable |
| `city` | `text` | nullable |
| `state` | `text` | nullable |
| `country` | `text` | nullable |
| `map_url` | `text` | nullable |
| `default_capacity` | `integer` | nullable |
| `created_at` / `updated_at` | `timestamptz` | not null |

**Relationships:** 1—* `Event`.

**Indexes:** index on `city` if/when multi-city offline events are reported on in aggregate.

**Future scalability considerations:** a recurring physical venue (e.g., a regular Bagalkot training hall) is just one `Venue` row reused across many `Event`s — no duplication needed.

---

## Entity: `Campaign`

| Field | Type | Constraints |
|---|---|---|
| `id` | `uuid` | PK |
| `name` | `text` | not null |
| `platform` | `text` | enum: `meta`, `google`, `whatsapp`, `organic`, `referral`, `other` |
| `external_campaign_id` | `text` | nullable — the platform's own campaign ID, for reconciliation with Ads Manager |
| `start_date` / `end_date` | `date` | nullable |
| `budget_amount` | `numeric(12,2)` | nullable |
| `status` | `text` | enum: `active`, `paused`, `ended` |
| `created_at` / `updated_at` | `timestamptz` | not null |

**Relationships:** 1—* `Registration`, 1—* `UTM`.

**Indexes:** index on `(platform, status)` for the active-campaigns admin view.

**Future scalability considerations:** if campaign spend/performance data is ingested from ad platforms directly (rather than only inferred from UTM), add a `campaign_metrics` time-series table rather than widening this one.

---

## Entity: `UTM`

| Field | Type | Constraints |
|---|---|---|
| `id` | `uuid` | PK |
| `registration_id` | `uuid` | FK → `Registration.id`, nullable (captured pre-registration in some designs) |
| `campaign_id` | `uuid` | FK → `Campaign.id`, nullable |
| `utm_source` | `text` | nullable |
| `utm_medium` | `text` | nullable |
| `utm_campaign` | `text` | nullable |
| `utm_term` | `text` | nullable |
| `utm_content` | `text` | nullable |
| `fbclid` / `fbp` / `fbc` | `text` | nullable — Meta click/browser identifiers |
| `gclid` | `text` | nullable — Google click identifier |
| `referrer_url` | `text` | nullable |
| `landing_page_url` | `text` | nullable |
| `captured_at` | `timestamptz` | not null |

**Relationships:** *—1 `Registration`, *—1 `Campaign`.

**Indexes:** index on `(utm_source, utm_campaign)` for attribution rollups.

**Future scalability considerations:** at very high traffic, consider capturing UTM data into an append-only events table (page-view level, not just registration level) so attribution isn't lost for visitors who never convert — deferred beyond V2's minimum scope.

---

## Entity: `Reminder`

| Field | Type | Constraints |
|---|---|---|
| `id` | `uuid` | PK |
| `event_id` | `uuid` | FK → `Event.id`, not null |
| `registration_id` | `uuid` | FK → `Registration.id`, nullable (null = broadcast to all registrants of the event) |
| `channel` | `text` | enum: `whatsapp`, `email`, `sms` |
| `template_name` | `text` | not null |
| `send_at` | `timestamptz` | not null — derived from `Event.starts_at`, not hardcoded |
| `status` | `text` | enum: `pending`, `sent`, `failed`, `cancelled` |
| `sent_at` | `timestamptz` | nullable |
| `error_message` | `text` | nullable |
| `created_at` | `timestamptz` | not null |

**Relationships:** *—1 `Event`, *—1 `Registration` (nullable).

**Indexes:** index on `(status, send_at)` — this is the query the scheduler polls.

**Future scalability considerations:** this table doubles as a simple job queue at V2's expected volume (§`SYSTEM_ARCHITECTURE.md` §10); if reminder volume grows substantially, migrate the dispatch mechanism to a dedicated queue without changing this table's shape.

---

## Entity: `Attendance`

| Field | Type | Constraints |
|---|---|---|
| `id` | `uuid` | PK |
| `event_id` | `uuid` | FK → `Event.id`, not null |
| `registration_id` | `uuid` | FK → `Registration.id`, not null, unique per event |
| `joined_at` | `timestamptz` | nullable |
| `left_at` | `timestamptz` | nullable |
| `duration_seconds` | `integer` | nullable |
| `source` | `text` | e.g. `zoom_webhook`, `manual_admin_entry` |
| `created_at` | `timestamptz` | not null |

**Relationships:** *—1 `Event`, 1—1 `Registration`.

**Indexes:** unique index on `(event_id, registration_id)`.

**Future scalability considerations:** this is the prerequisite for a future `Certificate` entity (deferred beyond V2's minimum scope, per the prior CTO Audit's roadmap) — completion criteria would read from `duration_seconds` against `Event`'s duration.

---

## Entity: `AdminUser`

| Field | Type | Constraints |
|---|---|---|
| `id` | `uuid` | PK |
| `name` | `text` | not null |
| `email` | `text` | unique, not null |
| `password_hash` | `text` | not null — strong one-way hash, never plaintext |
| `role` | `text` | enum: `super_admin`, `event_manager`, `marketing_analyst`, `viewer` |
| `status` | `text` | enum: `active`, `disabled` |
| `last_login_at` | `timestamptz` | nullable |
| `created_at` / `updated_at` | `timestamptz` | not null |

**Relationships:** 1—* `Event` (as creator), 1—* audit log entries (see below).

**Indexes:** unique index on `email`.

**Future scalability considerations:** if SSO becomes a requirement, add an `auth_provider` + `external_id` pair rather than replacing `password_hash`; keep both paths supported during migration.

> **Supporting table (not in the minimum list, required by PRD FR-19):** `admin_audit_log (id, admin_user_id, action, entity_type, entity_id, before, after, created_at)` — records every admin write action. Called out here for consistency with `PRD.md` §13 and `API_SPEC.md` auth requirements.

---

## Entity: `SiteSettings`

| Field | Type | Constraints |
|---|---|---|
| `id` | `uuid` | PK (single row in V2; key-value table if multi-tenant becomes a requirement) |
| `site_name` | `text` | not null |
| `default_meta_pixel_id` | `text` | nullable |
| `default_ga4_id` | `text` | nullable |
| `default_gtm_id` | `text` | nullable |
| `default_timezone` | `text` | not null, IANA name |
| `default_og_image_url` | `text` | nullable |
| `contact_email` | `text` | nullable |
| `contact_phone` | `text` | nullable |
| `social_links` | `jsonb` | nullable |
| `compliance_disclaimer` | `text` | nullable — rendered on relevant event types (PRD NFR-9) |
| `feature_flags` | `jsonb` | e.g. `{ "enableWaitlist": true }` |
| `updated_by_admin_id` | `uuid` | FK → `AdminUser.id` |
| `updated_at` | `timestamptz` | not null |

**Relationships:** *—1 `AdminUser` (last editor).

**Indexes:** none required — single-row table at V2 scope.

**Future scalability considerations:** if the business ever operates multiple distinct brands/sites from one platform, this becomes a `sites` table with a `site_id` foreign key threaded through `Event`; not needed for V2.

---

## Entity Relationship Summary (ASCII)

```
event_types 1───< Event >───1 Venue
                    │  ╲
                    │   ╲──< event_speakers >──1 Speaker
                    │
                    ├──< Registration >──1 UTM ──1 Campaign
                    │        │
                    │        ├──1 Attendance
                    │        └──< Reminder
                    │
                    └── series_id (self-reference, recurring occurrences)

AdminUser 1──< Event (created_by)
AdminUser 1──< admin_audit_log
AdminUser 1──  SiteSettings (updated_by)
```

## Consistency Notes

- Every entity and field name here matches the endpoints and payloads defined in `API_SPEC.md`.
- `Event.registration_questions` / `Registration.custom_field_responses` is the mechanism referenced in `PRD.md` FR-4 and §10 ("registration questions are configuration, not schema").
- `Certificate` is intentionally **not** included as a top-level entity in V2 — it is deferred future scope, noted under `Attendance`'s scalability considerations, consistent with `ROADMAP.md`.
