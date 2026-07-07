# Developer Handover — Viir Trading Events Platform (V2)

| | |
|---|---|
| **Document** | HANDOVER.md |
| **Purpose** | Get a new developer from zero to productive — understand, run, and safely extend this project |
| **Read this first, then** | `ARCHITECTURE_DECISIONS.md` (why things are the way they are) before changing anything that looks odd |

---

## 1. What this is, in one paragraph

A Next.js 14 (App Router) events platform for Viir Trading: a public funnel where visitors
discover and register for webinars/workshops/investor-awareness-programs/offline events, and an
authenticated admin dashboard where staff manage events, speakers, venues, registrations,
campaigns, site settings, and analytics. Everything is backed by one AWS DynamoDB table — there
is no separate backend service and no other database.

## 2. Tech stack

- **Framework:** Next.js 14, App Router, TypeScript throughout.
- **UI:** Tailwind CSS + shadcn/ui (Radix-based) components; `recharts` for the one chart on
  the Admin Analytics page.
- **Data:** AWS DynamoDB, single table, accessed via `@aws-sdk/lib-dynamodb`'s `DocumentClient`.
- **Validation:** `zod` for every API input.
- **Auth:** Custom session system (DynamoDB-backed sessions, `HttpOnly` cookies, CSRF double-
  submit) — no third-party auth provider.
- **Analytics:** GA4 + GTM via `@next/third-parties`, Meta Pixel + server-side Conversions API.
- **Testing:** `vitest`, service-layer unit tests with mocked repositories.
- **Hosting target:** Vercel (see `DEPLOYMENT.md`).

## 3. Repo map

```
app/                    Next.js routes (App Router)
  (public funnel)        page.tsx (root redirect), e/[slug]/ (event landing page), thank-you/
  admin/                 /admin/login (public), /admin/(dashboard)/* (authenticated)
  api/                   Every JSON API route, mirrors the feature areas below
  error.tsx, global-error.tsx, admin/(dashboard)/error.tsx   React error boundaries

components/
  landing/               Public-site presentational components (hero, registration form, sections)
  admin/                 Admin dashboard components (forms, dialogs, tables)
  analytics/              AnalyticsProvider, TrackedLink, ViewEventTracker
  ui/                    shadcn/ui primitives — generated, don't hand-edit unless you mean to

lib/
  db/
    keys.ts               THE single source of truth for every PK/SK/GSI key shape — read this first
    models/                DynamoDB item shape <-> domain type mappers (toXItem/fromXItem) per entity
    repositories/          One repository per entity — DynamoDB commands only, no business logic
    client.ts, table.ts    DynamoDB client/table-name resolution
  services/                Business logic per entity — capacity checks, idempotency, aggregation
  validation/              zod schemas per entity — the actual security boundary for every write
  auth/                   Password hashing, session tokens, rate limiter, cookies, audit log
  analytics/               track(), attribution cookies, Meta CAPI server helper, event catalog
  api/                     Shared route-handler helpers (response envelope, auth/permission middleware, security headers)

types/                    Shared TypeScript types — one file per entity, no logic
constants/                Enums/config values shared between client and server code
config/env.ts             The ONE place env vars are read/validated (zod schema)

docs/                     See §9 below for what's in here and when to read it
```

## 4. Running it locally

You need either a real (small/dev) DynamoDB table, or DynamoDB Local. For DynamoDB Local:

```bash
npm install --no-save dynamodb-local
node -e "require('dynamodb-local').launch(8000, null, [], true, true)"
```

Then create the table with the exact key schema in `DEPLOYMENT.md` §3 (a one-off script using
`@aws-sdk/client-dynamodb`'s `CreateTableCommand` — there's no CLI/migration tool for this, it's
a single explicit call). Set your `.env.local` (copy `.env.example`) with:

```
DYNAMODB_ENDPOINT=http://localhost:8000
DYNAMODB_TABLE_NAME=<your local table name>
AWS_ACCESS_KEY_ID=local
AWS_SECRET_ACCESS_KEY=local
AWS_REGION=ap-south-1
SESSION_SECRET=<any long random string for local dev>
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

Then:

```bash
npm install
npm run dev
```

You'll need at least one seeded `SiteSettings` row, one `AdminUser`, one `Venue`/`Speaker`, and
one published `Event` to see a working funnel — there's no seed script checked in (each
milestone's verification wrote its own throwaway one). See `RUNBOOK.md` §3 ("Creating the first
admin") for the admin account specifically.

## 5. Common commands

```bash
npm run dev         # dev server
npm run build       # production build — fails on a real TypeScript error (enforced since the Final Milestone hardening pass; don't re-enable `ignoreBuildErrors`)
npm test            # vitest run — full unit/service test suite (~150 tests, seconds)
npx tsc --noEmit    # typecheck without emitting — run this before trusting a build locally
```

There is no `npm run lint` config beyond the Next.js default — see `LAUNCH_CHECKLIST.md` §5,
ESLint isn't set up yet.

## 6. Concepts you need before touching code

Read `ARCHITECTURE_DECISIONS.md` in full once — it's short and every entry explains a
non-obvious choice you *will* run into. The two that trip people up fastest:

- **DynamoDB reserved keywords.** `status`, `capacity`, `name`, `type`, and others cannot appear
  bare in a `ConditionExpression`/`UpdateExpression` — they must be aliased via
  `ExpressionAttributeNames` (`#status`, `#capacity`, ...). This caused a real production bug
  once (every capacity-limited event silently failed to accept registrations) because the
  existing tests mock the DynamoDB client and never validate real expression syntax. **If you
  add a new `ConditionExpression`/`UpdateExpression` anywhere, check it against DynamoDB's
  reserved-word list, or better, verify it against a real DynamoDB Local instance once before
  trusting the mocked test suite alone.**
- **Cursor pagination, not page numbers.** Every list endpoint takes `cursor`/`limit` and
  returns `nextCursor` — there is no `page` param and no `total` count anywhere. Don't add one
  without reading `ARCHITECTURE_DECISIONS.md` §4 first.

## 7. Where to make a change — quick lookup

| I want to... | Start here |
|---|---|
| Add a field to an existing entity | `types/<entity>.ts` → `lib/db/models/<entity>.model.ts` (item mapping) → `lib/validation/<entity>.schema.ts` → the relevant service/route |
| Add a new API route | Mirror an existing one in `app/api/` for the auth pattern you need (`requireAuth`, `requirePermission`, or public) — always end in `successResponse`/`errorResponse`/`handleApiError`, never a bare `NextResponse.json` |
| Add a new admin screen | Copy the pattern of an existing `app/admin/(dashboard)/<x>/page.tsx` + its service/API route; gate any mutating action behind `useHasPermission` client-side **and** `requirePermission` server-side (never one without the other) |
| Add a new tracked analytics event | Add it to `lib/analytics/events.ts`'s `ANALYTICS_EVENT`, map it in `meta-pixel-map.ts` if it has a Meta equivalent, call `track()` from the component — never call `gtag`/`fbq`/`dataLayer.push` directly |
| Change something about DynamoDB keys/GSIs | Read `DYNAMODB_SCHEMA.md` and `lib/db/keys.ts` first — this is the one place a mistake is hardest to undo after real data exists |
| Debug a registration/analytics issue in production | `RUNBOOK.md` |
| Understand why something is built the way it is | `ARCHITECTURE_DECISIONS.md` |

## 8. Worked example: adding a new field to `Event`

Say you need to add a `livestreamUrl: string | null` field.

1. `types/event.ts` — add the field to the `Event` interface.
2. `lib/db/models/event.model.ts` — nothing to change if it's a plain scalar (the `...event`
   spread in `toEventItem` handles it automatically); only touch this file if the new field
   needs special DynamoDB handling (like `capacity`'s "must be absent, not null, for unlimited"
   trick — see that file's comments).
3. `lib/validation/event.schema.ts` — add it to `createEventSchema`/`updateEventSchema`.
4. `lib/services/event.service.ts` / `dynamodb-event.repository.ts` — usually nothing, since the
   service already passes the whole validated input through.
5. Admin UI: `components/admin/event-form.tsx` — add the input field.
6. Public UI: wherever it should render (e.g., `components/landing/venue-section.tsx` if it's
   join-related) — remember `EventDetail` (the public type) may need the field added too if it's
   not already part of the base `Event` type flowing through.
7. Add/update a test in `lib/services/event.service.test.ts` if the field affects any business
   logic (not needed for a pure pass-through field).
8. Run `npx tsc --noEmit` — TypeScript will point at every place that now needs updating if you
   missed one, because every one of these types is used, not just declared.

## 9. Documentation map

| Doc | Read it when... |
|---|---|
| `PRD.md` | You need the original business "why" behind the product |
| `SYSTEM_ARCHITECTURE.md` / `DATABASE_SCHEMA.md` / `DYNAMODB_SCHEMA.md` / `API_SPEC.md` | You need the technical design/contract (the *what*) |
| `ARCHITECTURE_DECISIONS.md` | You need the *why* behind a specific design choice |
| `ANALYTICS.md` | You're touching tracking, GA4/GTM/Meta Pixel/CAPI, or UTM attribution |
| `DEPLOYMENT.md` | You're setting up infrastructure or deploying |
| `RUNBOOK.md` | Something's broken in production |
| `LAUNCH_CHECKLIST.md` | You're about to launch, or checking what's deliberately deferred |
| `CHANGELOG.md` | You want the history of what shipped when, and what V1 debt was removed |
| `ROADMAP.md` | Historical planning document — note its milestone numbering predates and differs from what was actually implemented (see inline annotations in that file, and `CHANGELOG.md` for the real sequence) |

## 10. Things that look like bugs but aren't

- Empty footer/contact/compliance text on a fresh deploy — Site Settings starts blank by
  design (`RUNBOOK.md`).
- Admin Analytics' per-event Source/UTM/Trend views only ever show one event at a time — see
  `ARCHITECTURE_DECISIONS.md` §9.
- GA4/Meta ad-platform numbers not matching the Admin Dashboard's registration counts exactly —
  expected, different sources of truth (`RUNBOOK.md`).
- A newly-added GTM tag not firing — check for a CSP console error first (`DEPLOYMENT.md` §10).

## 11. Testing conventions

Every service test mocks its repository dependencies (see any `*.service.test.ts` for the
pattern) — never point a test at a real DynamoDB table. If you're adding a rate-limited or
DynamoDB-client-injecting service, follow `RegistrationService`'s constructor-injection pattern
(`rateLimiter` defaults to the real implementation but tests always inject a mock). There is no
automated E2E suite — see `ARCHITECTURE_DECISIONS.md` §18 for why, and do a manual pass against
a real DynamoDB Local instance for anything touching the registration/auth critical path before
calling it done.

## 12. Deploying

See `DEPLOYMENT.md` for the full procedure. Short version: this repo has no deployment
automation of its own (no `vercel.json`, no CI/CD config checked in) — deploys happen by
connecting the repo to a Vercel project and pushing to the tracked branch.
