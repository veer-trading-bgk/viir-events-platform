# Deployment Guide — Viir Trading Events Platform (V2)

| | |
|---|---|
| **Document** | DEPLOYMENT.md |
| **Milestone** | Final — Production Hardening & Launch Readiness |
| **Stack** | Next.js 14 (App Router) on Vercel · AWS DynamoDB (single-table) |
| **Depends on** | `DYNAMODB_SCHEMA.md` (table design), `ANALYTICS.md` (tracking config) |

---

## 1. Architecture summary

One Next.js app serves three things from the same codebase and the same DynamoDB table:
the public registration funnel (`/`, `/e/[slug]`, `/thank-you`), the admin dashboard
(`/admin/*`), and the JSON API (`/api/*`) both of those call. There is no separate backend
service, no Redis, no queue — session storage, rate limiting, and every read/write access
pattern all live in the one DynamoDB table (see `DYNAMODB_SCHEMA.md`).

## 2. Prerequisites

- An AWS account with a DynamoDB table provisioned (steps below).
- An IAM role/user with least-privilege DynamoDB access to that one table (steps below).
- A Vercel project (or any Next.js-compatible host) connected to this repository.
- A domain with DNS you control, for `NEXT_PUBLIC_SITE_URL` and the production origin.
- A Meta Business account + Pixel (for CAPI) and a GA4 property / GTM container, if analytics
  is wanted from day one (it can also be configured later — see §4 and `docs/ANALYTICS.md`).

## 3. DynamoDB setup

**Table name:** matches `DYNAMODB_TABLE_NAME` (defaults to `ViirEventsPlatform` — see
`lib/db/table.ts`).

**Billing mode:** on-demand (`PAY_PER_REQUEST`) — the documented recommendation in
`DYNAMODB_SCHEMA.md` §6, given traffic is ad-spend-driven and bursty (a Meta Ads campaign
going live can spike registrations quickly). Revisit provisioned + autoscaling only once
traffic is steady enough to forecast.

**Keys and indexes** (see `DYNAMODB_SCHEMA.md` §3 for what each one serves):

| Key | Type | Role |
|---|---|---|
| `PK` | String | Partition key (table) |
| `SK` | String | Sort key (table) |
| `GSI1PK` / `GSI1SK` | String | GSI1 — unique alternate-key lookups (event-by-slug, admin-by-email) |
| `GSI2PK` / `GSI2SK` | String | GSI2 — category listings sorted by time (events-by-status, campaign reporting, sessions-by-admin) |
| `GSI3PK` / `GSI3SK` | String | GSI3 — registration lookup by phone |

All three GSIs project `ALL` attributes.

**Point-in-time recovery (PITR):** enable it on the table. It's a single checkbox/CLI flag
with no operational overhead and no application changes, and it's the only reasonable
insurance against an accidental bad write (e.g., a bug or a mistaken bulk operation) — restore
to any point in the last 35 days. There was no explicit recommendation for this in
`DYNAMODB_SCHEMA.md`; treat it as a standard AWS best practice for any production table, not a
schema/architecture change.

**IAM policy** — the app's runtime identity needs exactly this (nothing broader):
```json
{
  "Effect": "Allow",
  "Action": ["dynamodb:GetItem", "dynamodb:PutItem", "dynamodb:UpdateItem", "dynamodb:DeleteItem", "dynamodb:Query", "dynamodb:TransactWriteItems"],
  "Resource": ["arn:aws:dynamodb:<region>:<account-id>:table/<table-name>", "arn:aws:dynamodb:<region>:<account-id>:table/<table-name>/index/*"]
}
```
No `Scan` permission is required — every access pattern in this app is a `Query`, `GetItem`, or
a keyed write (see `DYNAMODB_SCHEMA.md`'s zero-scan design). If a deployed role ever needs
`Scan`, that's a signal something regressed from the intended design, not a normal requirement.

## 4. Environment variables

See `.env.example` for the full, current list (kept in sync with `config/env.ts`'s validation
schema — if the two ever disagree, `config/env.ts` is authoritative). Summary:

| Variable | Required in production? | Notes |
|---|---|---|
| `SESSION_SECRET` | **Yes** | Long, random string (e.g. `openssl rand -hex 32`). Signs the session-token HMAC (`lib/auth/session-token.ts`) — losing/rotating it invalidates every existing admin session. |
| `DYNAMODB_TABLE_NAME` | Recommended | Defaults to `ViirEventsPlatform` if unset. |
| `AWS_REGION` | Recommended | Defaults to `ap-south-1` if unset. |
| `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` | **No — omit in production** | Local-dev-only, for DynamoDB Local. Production must rely on Vercel's/AWS's IAM role so no static credentials ever exist in an env var. |
| `DYNAMODB_ENDPOINT` | **No — omit in production** | Only set for local DynamoDB Local. |
| `NEXT_PUBLIC_SITE_URL` | **Yes** | The real production origin (`https://yourdomain.com`) — used for canonical URLs, sitemap, robots, JSON-LD, and CAPI's `event_source_url`. |
| `META_PIXEL_ID` / `META_ACCESS_TOKEN` | Only if using Meta CAPI | Missing `META_ACCESS_TOKEN` makes CAPI calls no-op gracefully (`{success:false, skipped:"not_configured"}`) rather than error — safe to launch without it and add later. |
| `META_TEST_EVENT_CODE` | No | Only set temporarily while verifying in Meta's Test Events tool; remove afterward. |
| `NEXT_PUBLIC_GA4_MEASUREMENT_ID` / `NEXT_PUBLIC_GTM_CONTAINER_ID` | No | Can also be set per-deploy via Site Settings (`/admin/settings`) — Settings wins over the env var when both are present (see `lib/analytics/resolve-config.ts`). |
| `NODE_ENV` | Set by the platform | Vercel sets this automatically; don't override it manually. |

**Where to set them:** Vercel dashboard → Project → Settings → Environment Variables, scoped
per environment (Production / Preview / Development). Never commit real values to the repo —
`.env.example` has none, by design.

## 5. Vercel configuration

- **Framework preset:** Next.js (auto-detected).
- **Build command:** `next build` (default). As of this milestone, `next.config.mjs` sets
  `typescript.ignoreBuildErrors: false` — the build now genuinely fails on a real TypeScript
  error, so a broken deploy can't silently ship. `eslint.ignoreDuringBuilds` stays `true` — no
  eslint config exists in this repo yet (see `LAUNCH_CHECKLIST.md`'s follow-up item).
- **Output:** standard Next.js serverless functions — no custom `vercel.json` is needed or
  present; every API route and dynamic page already declares its own rendering mode
  (`export const dynamic = "force-dynamic"` where live data requires it — see `/`, `/e/[slug]`,
  `/sitemap.xml`).
- **Node.js version:** whatever Vercel's current LTS default is; nothing in this codebase pins
  a specific version.
- **Domains:** attach the production domain in Vercel's Domains settings; Vercel provisions
  and renews the TLS certificate automatically — there is nothing to configure for HTTPS
  beyond pointing DNS at Vercel.
- **CORS:** not configured anywhere, deliberately — the app is same-origin only (the public
  pages call `/api/*` on their own origin; there's no cross-origin API consumer). If a future
  integration needs cross-origin access, that's a new requirement, not a missing default.

## 6. First deployment

1. Provision the DynamoDB table and IAM role (§3).
2. Set every required environment variable in Vercel (§4).
3. Connect the repository to a new Vercel project; deploy the `master`/`main` branch.
4. Once deployed, create the first `super_admin` account directly in DynamoDB (there is no
   public sign-up — see `RUNBOOK.md`'s "Creating the first admin" procedure) or via a one-off
   script using `AuthService`/`hashPassword` the same way the seed scripts in this milestone's
   verification did.
5. Log into `/admin/login`, go to `/admin/settings`, and fill in branding/contact/social/SEO
   defaults and (optionally) GA4/GTM IDs — the public site renders sensible fallbacks
   (generic site name, no analytics scripts) until this is done, but compliance/contact info in
   the footer stays empty until an admin sets it once.
6. Create at least one Venue, Speaker, and Event, publish the event, and confirm the funnel
   end-to-end using `LAUNCH_CHECKLIST.md`'s production verification steps.

## 7. Redeployment / rollback

- **Redeploy:** push to the connected branch; Vercel builds and deploys automatically. Every
  deploy is atomic and instant to cut over (no partial-rollout window to worry about).
- **Rollback:** Vercel dashboard → Deployments → find the last known-good deployment →
  "Promote to Production." This is the fastest, safest rollback path — it doesn't touch
  DynamoDB at all, so it's safe even if the bad deploy included a data-affecting bug (the data
  itself isn't rolled back, only the code serving it).
- **If a bad deploy wrote bad data** (not just bad code): DynamoDB PITR (§3) is the recovery
  path — restore to a new table at a point before the bad writes, then repoint
  `DYNAMODB_TABLE_NAME` at it. This is a rare, deliberate operation — see `RUNBOOK.md`.
- Rollback never requires touching environment variables unless the rollback target predates a
  since-added required variable — check the target commit's `.env.example` if rolling back
  across a large version gap.

## 8. Backup strategy

- **DynamoDB PITR** (§3) is the primary backup mechanism — continuous, automatic, 35-day
  retention, zero application changes.
- **On-demand backups**: for a pre-launch or pre-major-change snapshot, take an explicit
  on-demand DynamoDB backup (retained indefinitely until deleted) in addition to PITR.
- There is no separate "export registrations" backup need beyond this — the admin CSV export
  (`/admin/registrations` → Export CSV) is a convenience for analysts, not a backup mechanism.

## 9. Monitoring

- **Application logs:** every server-side log line is structured JSON (`lib/logger.ts`) —
  visible in Vercel's Runtime Logs (Project → Logs), filterable by the `message` field (e.g.
  `registration_failure`, `meta_capi_failed`, `unhandled_api_error`).
- **DynamoDB:** AWS CloudWatch's built-in table metrics (`ConsumedReadCapacityUnits`,
  `ConsumedWriteCapacityUnits`, `ThrottledRequests`, `SystemErrors`) — on-demand billing means
  throttling should be rare, but a sudden spike (e.g., a viral registration surge or an abuse
  attempt that got past rate limiting) would show up here first.
- **Uptime/health:** there is no dedicated `/api/health` endpoint. `GET /api/settings/public`
  is a reasonable stand-in (public, cheap, exercises a real DynamoDB read) for an external
  uptime monitor (UptimeRobot, Better Uptime, etc.) to poll.
- See `RUNBOOK.md` for what to do when any of these signal a problem.

## 10. Security headers — what's enforced and the one known trade-off

`next.config.mjs` sends `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`,
`Permissions-Policy`, `Strict-Transport-Security`, and a `Content-Security-Policy` on every
route. The CSP's `script-src`/`connect-src` allowlist is deliberately scoped to the domains
this app's own code actually loads (self, `googletagmanager.com`, `connect.facebook.net`,
`google-analytics.com`) rather than a strict nonce-based policy, **because GTM's entire value
proposition is letting a marketer add a new third-party tag from its own UI with no code
deploy** — a stricter CSP would silently block any tag from a domain not already in this list.

**If a newly configured GTM tag doesn't fire in production:** check the browser console for a
CSP violation naming the blocked domain, then add that domain to `CONTENT_SECURITY_POLICY` in
`next.config.mjs` and redeploy. This is a known, accepted operational trade-off, not a bug.

**Known Next.js 14.2.x advisories:** `npm audit` flags several `next` CVEs (image-optimizer
DoS, RSC cache-poisoning/DoS, WebSocket-upgrade SSRF, others) that are fixed only in Next 15,
not backported to 14.x. This app stays on 14.2.35 (the latest 14.x patch) deliberately — a
major-version upgrade is a real migration (React 19, changed caching/`cookies()`/`headers()`
semantics) explicitly out of scope for a "no architecture changes" hardening milestone. Mitigating
context: the Image Optimizer's wildcard `remotePatterns` is only reachable via `heroImageUrl`/
`photoUrl` values that only an authenticated `MANAGE_EVENTS` admin can set (not public input);
no `rewrites()` or i18n routing is used (rules out the smuggling/bypass advisories); no
WebSocket upgrades exist in this app. Upgrading to Next 15 is the correct long-term fix —
tracked as a scheduled post-launch project, not a pre-launch blocker (see
`LAUNCH_CHECKLIST.md`).

## 11. Troubleshooting a failed deployment

| Symptom | Likely cause | Fix |
|---|---|---|
| Build fails with a TypeScript error | A real type error (the build no longer swallows these — see §5) | Fix the error; do not re-enable `ignoreBuildErrors` |
| Build succeeds but every page 500s | `SESSION_SECRET` missing — `assertServerEnv` throws the moment any session code path runs | Set `SESSION_SECRET` in Vercel and redeploy |
| Public pages 500, admin works | DynamoDB reachable but the seeded Event/Venue/Speaker/Settings rows are missing (fresh table) | See step 6 above — this is expected on a truly empty table, not a bug |
| `ResourceNotFoundException` in logs | `DYNAMODB_TABLE_NAME` doesn't match the real table name, or the table doesn't exist in `AWS_REGION` | Verify both against the actual provisioned table |
| Registrations always fail with a generic conflict | Check for a `ValidationException` reason in the logs — DynamoDB reserved-keyword bugs surface exactly this way (see the Milestone 6/7 fix history for `capacity`); any new `ConditionExpression` added later must alias every reserved word |
