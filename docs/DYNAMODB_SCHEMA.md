# DynamoDB Schema — Viir Trading Events Platform (V2)

| | |
|---|---|
| **Document** | DYNAMODB_SCHEMA.md |
| **Version** | 2.0.0-draft |
| **Status** | Draft — logical + physical design, no live table provisioned |
| **Supersedes** | `DATABASE_SCHEMA.md` (relational/Postgres design) as the authoritative schema — see the notice at the top of that document |
| **Implements** | `lib/db/keys.ts`, `lib/db/models/*`, `lib/db/repositories/*` (interfaces only) |

> **Decision, Milestone 2:** the platform's production datastore is AWS DynamoDB — a single table, not Postgres/Prisma/Drizzle/any SQL engine. Everything below is a logical design; no table has been created in AWS or DynamoDB Local as part of this milestone, and no repository interface has a concrete implementation yet (Milestone 3+).

---

## 1. Design Summary

One table (`ViirEventsPlatform` by default, configurable via `DYNAMODB_TABLE_NAME`) holds every entity: Event, Registration, Speaker, Venue, Attendance, Campaign, Reminder, Site Settings, and Admin User. UTM is embedded on the Registration item rather than stored separately — see §2.

Three techniques, used together, get every access pattern in §4 to a single, targeted query with **zero table scans**, using exactly the three GSIs requested:

1. **Parent-partition colocation** — Registrations, Reminders, Attendance, and Event↔Speaker links for a given event are stored in that event's own partition (`PK = EVENT#<eventId>`), so "list the children of this event" is a plain `Query` with no GSI at all.
2. **The directory pattern** — Speaker, Venue, Campaign, and Admin User are small, bounded reference-data sets (tens to low thousands of items, not millions), so all items of one of these types share a single fixed partition (`SPEAKERS`, `VENUES`, `CAMPAIGNS`, `ADMINS`). Listing "all speakers" or "all venues" is one `Query` against that partition — a technique that would be wrong for high-volume entities like Registration, which is exactly why Registration does **not** use it.
3. **Shadow items** — three access patterns (registration-by-email, registration-by-ID-alone, and UTM-source reporting) are served by writing an extra, lightweight item into the base table's own PK/SK space at a different key, instead of consuming a fourth or fifth GSI. A GSI costs additional provisioned/on-demand write capacity and storage *for the whole table, indefinitely*; a shadow item costs one extra `PutItem` at write time and is otherwise free to reason about. See §3.3 and §5.

## 2. Entities and Their Item Shapes

| Entity | Storage shape | Why |
|---|---|---|
| Event | Own dedicated partition, `PK = EVENT#<eventId>`, `SK = METADATA` | High query diversity (by slug, by status+date) *and* is the parent partition for four other item types — the one entity that genuinely needs its own partition per item. |
| Event↔Speaker link | Colocated: `PK = EVENT#<eventId>`, `SK = SPEAKER#<speakerId>` | Many-to-many junction; colocating it in the event's partition makes "list speakers for this event" free (no GSI). |
| Registration | Colocated: `PK = EVENT#<eventId>`, `SK = REGISTRATION#<registeredAt>#<registrationId>` | Naturally high-volume; belongs under its event so "list registrations for event" is free. |
| Reminder | Colocated: `PK = EVENT#<eventId>`, `SK = REMINDER#<sendAt>#<reminderId>` | Same reasoning as Registration. |
| Attendance | Colocated: `PK = EVENT#<eventId>`, `SK = ATTENDANCE#<registrationId>` | Same reasoning; also gives O(1) `GetItem` for "did this registration attend." |
| UTM | **Embedded** as an `utm` object directly on the Registration item — not its own item | A strict 1:1 relationship with no independent access pattern of its own; DynamoDB guidance is to embed exactly this case rather than split it into a second item and pay for a second read every time. `types/utm.ts`'s `Utm.id`/`registrationId` are dropped since both are implicit once embedded (see `lib/db/models/utm.model.ts`). |
| Speaker | Directory: `PK = SPEAKERS`, `SK = SPEAKER#<speakerId>` | Bounded reference data. |
| Venue | Directory: `PK = VENUES`, `SK = VENUE#<venueId>` | Bounded reference data. |
| Campaign | Directory: `PK = CAMPAIGNS`, `SK = CAMPAIGN#<campaignId>` | Bounded reference data. |
| Admin User | Directory: `PK = ADMINS`, `SK = ADMIN#<adminId>` | Bounded reference data. |
| Site Settings | Singleton: `PK = SETTINGS`, `SK = SETTINGS` | Exactly one row, ever. |

Every item also carries an `entityType` attribute (`constants/db.ts`'s `ENTITY_TYPE`) so a raw item can be identified defensively during deserialization, independent of its key shape.

### Denormalization

- **Event → Venue:** the Event item stores both `venueId` (the reference, for admin editing) and a `venueSnapshot` (name/type/platform/joinUrl/address) copied at assignment time, so rendering an event page never needs a second read for its venue. Venue data changes rarely, so this is a safe trade.
- **Event → Speaker:** the link item stores a `speakerSnapshot` (name/photo/credentials) for the same reason. **Trade-off, documented, not built:** editing a speaker's bio means updating both the canonical `SPEAKERS/SPEAKER#<id>` record and every `EVENT#<id>/SPEAKER#<speakerId>` link snapshot for events that speaker is currently assigned to. This fan-out is small (a speaker is assigned to a handful of events at once) and is a Milestone 3 implementation concern — see §6 for a streams-based mitigation if it's ever needed.

## 3. Keys

### 3.1 Primary key (PK / SK)

| Pattern | Used by |
|---|---|
| `EVENT#<eventId>` / `METADATA` | Event's own record |
| `EVENT#<eventId>` / `SPEAKER#<speakerId>` | Event↔Speaker link |
| `EVENT#<eventId>` / `REGISTRATION#<registeredAt>#<registrationId>` | Registration |
| `EVENT#<eventId>` / `REMINDER#<sendAt>#<reminderId>` | Reminder |
| `EVENT#<eventId>` / `ATTENDANCE#<registrationId>` | Attendance |
| `SPEAKERS` / `SPEAKER#<speakerId>` | Speaker |
| `VENUES` / `VENUE#<venueId>` | Venue |
| `CAMPAIGNS` / `CAMPAIGN#<campaignId>` | Campaign |
| `ADMINS` / `ADMIN#<adminId>` | Admin User |
| `SETTINGS` / `SETTINGS` | Site Settings (singleton) |
| `REGISTRATIONEMAIL#<email>` / `REGISTRATION#<registeredAt>#<registrationId>` | Shadow: registration-by-email |
| `REGISTRATIONID#<registrationId>` / `POINTER` | Shadow: registration-by-ID |
| `UTMSOURCE#<utmSource>#<utmCampaign>` / `REGISTRATION#<registeredAt>#<registrationId>` | Shadow: UTM-source reporting |

Every prefix (`EVENT#`, `SPEAKER#`, `REGISTRATIONEMAIL#`, …) is centralized once in `constants/db.ts` and never inlined elsewhere — `lib/db/keys.ts` is the single function library that builds every key, so no two files can disagree on a key's shape.

### 3.2 GSI1 — unique alternate-key lookups

One item per key; exactly the shape a point lookup needs.

| GSI1PK | GSI1SK | Serves |
|---|---|---|
| `EVENTSLUG#<slug>` | `EVENT` | "Get event by slug" (public landing page) |
| `ADMINEMAIL#<email>` | `ADMIN` | "Admin login lookup" |

### 3.3 GSI2 — category listings sorted by time

One-to-many, always paired with a timestamp in the sort key so results come back pre-ordered.

| GSI2PK | GSI2SK | Serves |
|---|---|---|
| `EVENTSTATUS#<status>` | `<startsAt>#<eventId>` | "List upcoming events" (status = published) and each admin status tab |
| `CAMPAIGN#<campaignId>` (sparse — only present when a registration has a `campaignId`) | `<registeredAt>#<registrationId>` | "Campaign reporting" |
| `REMINDERSTATUS#<status>` | `<sendAt>#<reminderId>` | "Reminder lookup" in its most important form: the scheduler's cross-event "find every reminder due right now" poll (`GSI2PK = REMINDERSTATUS#pending`, `GSI2SK <= now`) |

### 3.4 GSI3 — registration lookup by phone

| GSI3PK | GSI3SK | Serves |
|---|---|---|
| `PHONE#<phone>` | `<registeredAt>#<registrationId>` | "Find registration by phone" — phone/WhatsApp is this business's primary contact channel, so it gets a dedicated GSI rather than a shadow item. |

**Why not a fourth GSI for email, and a fifth for UTM reporting?** Both would work, but neither is *required* — the shadow-item technique in §3.1 covers them at lower ongoing cost (no new index to provision or monitor, just one extra item write), which is the more defensible choice against the instruction to "only create indexes that are actually required."

## 4. Access Patterns

Every pattern requested, mapped to exactly one mechanism, with zero scans.

| # | Access pattern | Mechanism | Scan? |
|---|---|---|---|
| 1 | Get event by slug | GSI1 query, `GSI1PK = EVENTSLUG#<slug>` | No |
| 2 | List upcoming events | GSI2 query, `GSI2PK = EVENTSTATUS#published`, sorted by `GSI2SK` | No |
| 3 | Get event by ID (admin edit) | `GetItem`, `PK = EVENT#<id>`, `SK = METADATA` | No |
| 4 | List registrations for event | `Query`, `PK = EVENT#<id>`, `SK begins_with REGISTRATION#` | No |
| 5 | Find registration by phone | GSI3 query, `GSI3PK = PHONE#<phone>` | No |
| 6 | Find registration by email | `Query` on the `REGISTRATIONEMAIL#<email>` shadow partition, then resolve each pointer | No |
| 7 | Get registration by ID alone (`GET /registrations/:id`) | `GetItem` on the `REGISTRATIONID#<id>` shadow (a pointer), then `GetItem` the primary record | No |
| 8 | Admin login lookup | GSI1 query, `GSI1PK = ADMINEMAIL#<email>` | No |
| 9 | Attendance lookup | `GetItem`, `PK = EVENT#<id>`, `SK = ATTENDANCE#<registrationId>` | No |
| 10 | Reminder lookup (due-now, cross-event) | GSI2 query, `GSI2PK = REMINDERSTATUS#pending`, `GSI2SK <= now` | No |
| 11 | Reminder lookup (for one event) | `Query`, `PK = EVENT#<id>`, `SK begins_with REMINDER#` | No |
| 12 | Settings lookup | `GetItem`, `PK = SETTINGS`, `SK = SETTINGS` | No |
| 13 | Campaign reporting | GSI2 query, `GSI2PK = CAMPAIGN#<campaignId>` | No |
| 14 | UTM reporting | `Query` on the `UTMSOURCE#<source>#<campaign>` shadow partition | No |
| 15† | List speakers for event | `Query`, `PK = EVENT#<id>`, `SK begins_with SPEAKER#` | No |
| 16† | List all speakers (admin roster) | `Query`, `PK = SPEAKERS` | No |
| 17† | List all venues (admin roster) | `Query`, `PK = VENUES` | No |
| 18† | List all campaigns (admin roster) | `Query`, `PK = CAMPAIGNS` | No |
| 19† | List all admins (admin management) | `Query`, `PK = ADMINS` | No |

*(† — inferred/implied access patterns, not explicitly listed in the milestone brief but necessary for the entities it names to be manageable at all; included for completeness, using the same zero-GSI directory pattern as everything else in that family.)*

## 5. Example Records

**Event** (`EVENT#3f1c.../METADATA`):
```json
{
  "PK": "EVENT#3f1c2b40-1a2b-4c3d-9e8f-a1b2c3d4e5f6",
  "SK": "METADATA",
  "GSI1PK": "EVENTSLUG#free-stock-market-webinar-jul-2026",
  "GSI1SK": "EVENT",
  "GSI2PK": "EVENTSTATUS#published",
  "GSI2SK": "2026-07-20T06:00:00.000Z#3f1c2b40-1a2b-4c3d-9e8f-a1b2c3d4e5f6",
  "entityType": "EVENT",
  "id": "3f1c2b40-1a2b-4c3d-9e8f-a1b2c3d4e5f6",
  "slug": "free-stock-market-webinar-jul-2026",
  "title": "Free Stock Market Webinar",
  "eventTypeKey": "webinar",
  "status": "published",
  "startsAt": "2026-07-20T06:00:00.000Z",
  "timezone": "Asia/Kolkata",
  "capacity": 500,
  "registrationCount": 214,
  "venueId": "8a...",
  "venueSnapshot": { "name": "Zoom", "type": "online", "platform": "zoom", "joinUrl": "https://...", "addressLine": null, "city": null, "state": null, "country": null, "mapUrl": null }
}
```

**Registration** (`EVENT#3f1c.../REGISTRATION#2026-07-01T10:15:00.000Z#9c2a...`):
```json
{
  "PK": "EVENT#3f1c2b40-1a2b-4c3d-9e8f-a1b2c3d4e5f6",
  "SK": "REGISTRATION#2026-07-01T10:15:00.000Z#9c2ab1e0-...",
  "GSI3PK": "PHONE#9876543210",
  "GSI3SK": "2026-07-01T10:15:00.000Z#9c2ab1e0-...",
  "GSI2PK": "CAMPAIGN#c1a0...",
  "GSI2SK": "2026-07-01T10:15:00.000Z#9c2ab1e0-...",
  "entityType": "REGISTRATION",
  "id": "9c2ab1e0-...",
  "eventId": "3f1c2b40-1a2b-4c3d-9e8f-a1b2c3d4e5f6",
  "name": "Priya Sharma",
  "email": "priya@example.com",
  "phone": "9876543210",
  "status": "registered",
  "customFieldResponses": { "hasDemat": true },
  "utm": { "utmSource": "facebook", "utmMedium": "cpc", "utmCampaign": "jul-2026-webinar", "fbp": "...", "fbc": "...", "capturedAt": "2026-07-01T10:15:00.000Z" }
}
```

**Companion shadow items written alongside the Registration above** (same write, different keys):
```json
{ "PK": "REGISTRATIONEMAIL#priya@example.com", "SK": "REGISTRATION#2026-07-01T10:15:00.000Z#9c2ab1e0-...", "entityType": "REGISTRATION_EMAIL_SHADOW", "eventId": "3f1c...", "registeredAt": "2026-07-01T10:15:00.000Z", "registrationId": "9c2ab1e0-..." }
{ "PK": "REGISTRATIONID#9c2ab1e0-...", "SK": "POINTER", "entityType": "REGISTRATION_ID_SHADOW", "eventId": "3f1c...", "registeredAt": "2026-07-01T10:15:00.000Z", "registrationId": "9c2ab1e0-..." }
{ "PK": "UTMSOURCE#facebook#jul-2026-webinar", "SK": "REGISTRATION#2026-07-01T10:15:00.000Z#9c2ab1e0-...", "entityType": "UTM_SOURCE_SHADOW", "eventId": "3f1c...", "registrationId": "9c2ab1e0-...", "registeredAt": "2026-07-01T10:15:00.000Z", "status": "registered", "utmSource": "facebook", "utmMedium": "cpc", "utmCampaign": "jul-2026-webinar" }
```

## 6. Scaling Strategy

- **Registration/Reminder/Attendance under an Event's partition:** DynamoDB's per-partition throughput ceiling is generous, but a single *extremely* high-traffic event (tens of thousands of registrations landing in a short burst) could concentrate write load on one partition key. At the volumes in `docs/PRD.md`/`docs/ROADMAP.md` (thousands, not millions, per event) this is not a concern; if it ever became one, the mitigation is a written-at-creation-time shard suffix on very large events' registration SK (`REGISTRATION#<shard>#<registeredAt>#<id>`), not a schema rewrite.
- **Directory partitions (`SPEAKERS`/`VENUES`/`CAMPAIGNS`/`ADMINS`):** safe into the low thousands of items each. If any of these ever grew far beyond that (not expected for this business), the fix is the same one used for Event: give the entity its own per-item partition plus a GSI2-style status/category index, rather than the shared directory partition.
- **GSI2's `EVENTSTATUS`/`CAMPAIGN`/`REMINDERSTATUS` overload:** each prefix's cardinality is bounded (4 event statuses, a moderate number of campaigns, 4 reminder statuses) — none of these become a hot single partition the way a single unbounded value would.
- **Projections:** all three GSIs are specified with `ALL` projection for simplicity at this stage. Once real item sizes and query patterns are known, tightening to `INCLUDE` with only the attributes each specific query needs is a pure cost optimization, not a schema change.
- **Read/write capacity mode:** on-demand is the right starting mode given traffic is ad-spend-driven and bursty (a Meta Ads campaign going live can spike registrations quickly); provisioned + autoscaling becomes worth revisiting only once traffic is steady and predictable enough to forecast.

## 7. Future Expansion Strategy

- **Reverse lookups not built now:** "list events a given speaker/venue is part of" would need a new GSI keyed off the link item (e.g. `GSI_PK = SPEAKER#<speakerId>`, `GSI_SK = <startsAt>#<eventId>` on the `EVENT#<id>/SPEAKER#<speakerId>` link item) — not built because it isn't a requested access pattern today, but the link item already carries everything such a GSI would need.
- **Denormalization sync:** if speaker-bio edits ever need to propagate to in-flight event pages automatically rather than at admin-save time, a DynamoDB Streams-triggered function reacting to `SPEAKERS/SPEAKER#<id>` updates and rewriting the affected `EVENT#<id>/SPEAKER#<speakerId>` snapshots is the natural mechanism — not built now.
- **Certificates/attendance-based completion** (deferred per the prior CTO Audit's roadmap) would read `Attendance.durationSeconds` against the Event's duration and write a new, independent item type (e.g. `EVENT#<id>/CERTIFICATE#<registrationId>`) — additive, no change to anything in this document.
- **Unlimited event types confirmed:** `eventTypeKey` is a plain attribute on the Event item and is never part of any key or GSI prefix (the status-based `EVENTSTATUS#<status>` prefix was deliberately chosen over an `EVENTTYPE#<type>` one, since status is the more common filter). Adding a new event type is therefore a pure data change — a new string value, written by whichever admin flow creates it — with no migration, no new GSI, and no change to `lib/db/keys.ts`. If "list events by type" becomes a first-class requirement later, it's addable as a fourth GSI or a compound `EVENTSTATUS#<status>#<type>` prefix without disturbing anything documented here.
- **Pagination contract:** `docs/API_SPEC.md`'s `page`/`limit`/`total` convention doesn't map cleanly onto DynamoDB's cursor-based (`LastEvaluatedKey`) pagination, which has no cheap "total count." The repository interfaces in `lib/db/repositories/*` return `{ items, nextCursor }` (see `types/common.ts`'s new `CursorPaginationResult<T>`), which is what DynamoDB actually gives you. Resolved for `GET /api/events` in Milestone 3; the same convention applies to any future list endpoint.

## 8. Milestone 4 Addendum — Session &amp; Rate-Limit Storage

Two new item types, added for Authentication & Admin Foundation. Neither was in the original entity list (§1) — both are infrastructure this milestone explicitly commissions ("Session Storage: use DynamoDB," "Login rate limiting"), not a redesign of anything above.

### Session

| | |
|---|---|
| PK / SK | `SESSION#<tokenHash>` / `METADATA` |
| GSI2PK / GSI2SK | `ADMINSESSIONS#<adminUserId>` / `<createdAt>#<sessionId>` |

`Session.id` **is** the token hash (HMAC-SHA256 of the raw token, keyed by `SESSION_SECRET` — see `lib/auth/session-token.ts`), not a separately-issued identifier. A hash is one-way, so storing/logging/returning it is safe; only the raw token — which is never persisted anywhere, only held in the client's `HttpOnly` cookie — can actually authenticate a request. This is why Session gets a dedicated per-item partition (`SESSION#<hash>`) rather than the "directory" pattern used for Speaker/Venue/Campaign/Admin: the primary lookup (validating a session) happens on every single authenticated request and needs to be a direct `GetItem`, not a shared-partition `Query`.

The GSI2 addition follows the established "category sorted by time" shape exactly (a fourth prefix alongside `EVENTSTATUS`/`CAMPAIGN`/`REMINDERSTATUS`) — no new GSI required. It answers "list this admin's active sessions," which is what powers both "log out everywhere" (`revokeAllForAdminUser`) and a future "your devices" admin UI.

A `ttl` attribute (epoch seconds, derived from `expiresAt`) lets DynamoDB's native TTL feature clean up expired sessions on its own — housekeeping only; the actual security boundary is `AuthService.validateSession()`'s explicit `expiresAt`/`revokedAt`/idle-timeout checks, since TTL deletion is eventually consistent, not instant.

### Rate-limit counter

| | |
|---|---|
| PK / SK | `RATELIMIT#<scope>#<identifier>#<bucket>` / `METADATA` |

`bucket` is a fixed time-window identifier (current-time ÷ window-length, floored) baked directly into the key — every window is therefore a brand-new item, so incrementing it is a single atomic `if_not_exists(...) + 1` with no read-modify-write race and no explicit reset logic. A `ttl` attribute lets old windows expire on their own. See `lib/auth/rate-limiter.ts`.

### Account lockout (on the existing AdminUser item, not a new item)

`failedLoginAttempts` (number) and `lockedUntil` (string | null) were added to `AdminUserItem`/`AdminUserWithCredentials` — storage-only fields, following the same pattern as `passwordHash` (never exposed on the shared `AdminUser` type). `recordFailedLogin` atomically increments the counter via `UpdateItem`; crossing the threshold sets `lockedUntil` in a second, immediately-following call. This protects one account against a distributed attack across many IPs, independent of the IP-based rate limiter above.
