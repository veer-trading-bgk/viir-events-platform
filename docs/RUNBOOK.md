# Operations Runbook — Viir Trading Events Platform (V2)

| | |
|---|---|
| **Document** | RUNBOOK.md |
| **Milestone** | Final — Production Hardening & Launch Readiness |
| **Audience** | Whoever is on call when something breaks in production |
| **Depends on** | `DEPLOYMENT.md` (infrastructure), `ANALYTICS.md` (tracking-specific debugging) |

---

## 1. Health checks

There is no dedicated `/api/health` route. Use these as a stand-in, in order of how much they
actually exercise:

1. `GET /robots.txt` — confirms the app is serving at all (static, no DynamoDB dependency).
2. `GET /api/settings/public` — confirms DynamoDB is reachable (real read, no auth needed).
3. Load the current published event's `/e/[slug]` page — confirms the full read path
   (event + venue + speakers composition) and that GA4/GTM/Pixel scripts load.
4. `POST /api/auth/login` with a known test admin account (staging only, never production) —
   confirms the write path and session issuance.

## 2. Log locations

Every server-side event is one line of structured JSON (`lib/logger.ts`) — `{ level, message,
timestamp, context }`. In Vercel: Project → Logs (Runtime Logs), filterable by `message`.
Common `message` values to search for:

| `message` | Meaning |
|---|---|
| `registration_failure` | A registration attempt was rejected — `context.reason` says why (`event_not_found`, `event_not_open`, `registration_window_closed`, `event_at_capacity`, `rate_limited`, or a validation/DB error) |
| `registration_success` / `registration_idempotent_replay` | Normal successful paths |
| `meta_capi_failed` / `meta_capi_not_configured` | Server-side ad tracking — see §7 |
| `client_js_error` | A visitor's browser threw an uncaught error (reported via `AnalyticsProvider`) |
| `client_render_error` / `admin_render_error` / `root_layout_render_error` | A React error boundary caught a render failure (`app/error.tsx` / `app/admin/(dashboard)/error.tsx` / `app/global-error.tsx`) |
| `unhandled_api_error` | Something threw an error type `handleApiError` didn't recognize — always worth investigating, this is the catch-all |
| `permission_denied` (audit log) | An authenticated admin tried an action their role doesn't allow, or a CSRF check failed |
| `login_failure` (audit log) | A failed login attempt — check `reason` for `rate_limited` vs `account_locked` vs bad credentials |

## 3. Common production issues

### "Registrations are failing for everyone"
1. Check `registration_failure` log volume and its `reason` field.
2. `rate_limited` at volume → see §5 (registration abuse) — this is working as intended, not a bug.
3. A DB error / `ValidationException` reason → likely a reserved-keyword or malformed
   `ConditionExpression` bug (this happened once already — see the Milestone 6/7 fix history
   for the `capacity` keyword). Check the exact DynamoDB error message in the log context.
4. `event_not_open` / `registration_window_closed` at volume for ONE event → the event's
   `status`/`startsAt` may have been edited unexpectedly; check `/admin/events/:id`.

### "An admin can't log in"
1. Check `login_failure` audit events for that email — `reason: account_locked` means 5+ failed
   attempts triggered the 15-minute lockout (`constants/auth.ts`'s `ACCOUNT_LOCKOUT`). It clears
   itself automatically after the window; there's no manual unlock action in the UI.
2. `reason: rate_limited` means that IP hit 10 login attempts in 15 minutes — also self-clearing.
3. Neither of those, and credentials are confirmed correct → check the admin's `status` field
   on their AdminUser record (must be `active`, not `disabled`).

### "Creating the first admin" (no UI for this — bootstrapping only)
There is no public sign-up and no "create the first admin" button by design (see
`PERMISSION.MANAGE_ADMINS` — only an existing super_admin can create more). For a brand-new
table with zero admins, insert the first `AdminUser` item directly (matching
`lib/db/models/admin-user.model.ts`'s `AdminUserItem` shape), with `passwordHash` produced by
`lib/auth/password.ts`'s `hashPassword()` (format: `scrypt$<saltHex>$<hashHex>`) — do this via a
one-off script run with production credentials, never by hand-crafting the hash.

### "A newly configured GTM tag isn't firing"
Not a bug — see `DEPLOYMENT.md` §10. Check the browser console for a CSP violation and add the
tag's domain to `next.config.mjs`'s `CONTENT_SECURITY_POLICY`.

### "GA4/Meta reports don't match what the admin dashboard shows"
Expected, not a bug — GA4/Meta count *ad-platform-side* events (subject to their own
deduplication, ad-blockers, ITP/cookie restrictions); the Admin Analytics screens count
*confirmed DynamoDB registrations*. The database is the source of truth for "how many people
actually registered"; GA4/Meta are the source of truth for "how the ad campaign performed." See
`docs/ANALYTICS.md`'s Attribution model section.

### "The public site is up but the footer/contact/compliance text is empty"
Expected on a fresh deploy — that content lives in Site Settings
(`/admin/settings`), not hardcoded, and starts blank until an admin fills it in once (see
`DEPLOYMENT.md` step 6). Not a bug; it's the direct consequence of removing hardcoded V1
content in Milestone 6.

## 4. Incident response

This platform has no formal on-call rotation defined — apply standard judgment on severity:

- **Critical** (registration or admin login fully down for all users): treat as page-worthy.
  Check DynamoDB reachability first (§1 health checks), then recent deploys (roll back per
  `DEPLOYMENT.md` §7 if the timing lines up with a deploy).
- **High** (one specific event/feature broken, most of the site fine): fix-forward during
  business hours unless it's actively blocking a live ad campaign's registration flow.
- **Low** (a cosmetic issue, a single admin's account locked, a GTM tag not firing): normal
  priority, no immediate action needed.

For anything data-affecting (a bug that wrote incorrect data, not just served an error), stop
and assess before taking a destructive corrective action — see `DEPLOYMENT.md` §8 (PITR) for
how to recover a specific point in time rather than guessing at a manual fix.

## 5. DynamoDB troubleshooting

| Symptom | Diagnosis | Action |
|---|---|---|
| `ResourceNotFoundException` in logs | Table name/region mismatch, or table doesn't exist | Verify `DYNAMODB_TABLE_NAME`/`AWS_REGION` against the real table (see `DEPLOYMENT.md` §3) |
| `ProvisionedThroughputExceededException` / throttling | Traffic spike beyond on-demand's burst capacity (rare — on-demand auto-scales, but a very sudden, very large spike can still throttle momentarily) | Check CloudWatch `ThrottledRequests`; on-demand recovers on its own within minutes — no manual capacity change needed |
| `ConditionalCheckFailedException` surfacing as unexpected 409/410s | This is often *correct* behavior (capacity/idempotency/status checks are enforced via `ConditionExpression` — see `dynamodb-registration.repository.ts`) | Confirm the specific event's `status`/`capacity`/`registrationCount` before assuming it's a bug |
| `ValidationException: ... reserved keyword` | A `ConditionExpression`/`UpdateExpression` uses a DynamoDB reserved word (`status`, `capacity`, `name`, `type`, etc.) unaliased | Alias it via `ExpressionAttributeNames` — see the fix already applied in `dynamodb-registration.repository.ts` for the exact pattern |
| Registration counts look wrong on an event | `registrationCount` is an atomically-incremented counter on the Event item, not a live count of registration rows | If it's ever suspected to have drifted, the authoritative count is `COUNT(*)` over that event's actual registration items (paginate `listByEvent` to completion) — there is no built-in reconciliation job, so this would be a manual one-off script if ever needed |
| "Registrations by Source"/"UTM Breakdown" is slow for one event | That event has a very large number of registrations — these three Admin Analytics views fully paginate one event's registrations (bounded per event, but not free) — see `lib/services/analytics.service.ts`'s docstring | Expected behavior at scale; if it becomes a real problem, that's a signal to revisit the "per-event, not platform-wide" design tradeoff documented there |

## 6. Analytics troubleshooting

See `docs/ANALYTICS.md` §9 ("Debug instructions") for the full list. Quick reference:

- **GA4/GTM not loading at all on the public site:** check `/admin/settings` has
  `defaultGa4Id`/`defaultGtmId` set, or that `NEXT_PUBLIC_GA4_MEASUREMENT_ID`/
  `NEXT_PUBLIC_GTM_CONTAINER_ID` are set as env vars (Settings wins if both are set).
- **Meta Pixel/CAPI events not deduplicating in Meta's Events Manager:** confirm the browser
  Pixel call and the server CAPI call for the same occurrence used the same `eventID` — see
  `docs/ANALYTICS.md` §5.
- **CAPI silently not sending anything:** check for `meta_capi_not_configured` in logs —
  means `META_ACCESS_TOKEN` isn't set. This is a deliberate no-op, not a crash.
- **A specific event's analytics look empty:** confirm registrations actually exist for that
  event (`GET /api/registrations?eventId=...`) before assuming the aggregation is broken.

## 7. Registration abuse / suspicious traffic

The public registration endpoint is rate-limited at 20 attempts per IP per 10 minutes
(`constants/auth.ts`'s `REGISTRATION_RATE_LIMIT`). If legitimate traffic is being blocked
(e.g., a large office/campus behind one NAT IP registering for a popular event), that's a
false positive worth knowing about but the fix is a deliberate threshold change (a code
change + redeploy), not a runtime toggle — there is no admin UI to adjust or bypass this.
If you suspect *actual* abuse (a bot spamming an event to exhaust its capacity), check
`registration_failure` logs with `reason: rate_limited` grouped by the reported IP
(`getClientIp` — trusts `x-forwarded-for`, which is safe specifically because Vercel's edge
sets this correctly and it can't be spoofed by the client on that platform; this assumption
does not hold if ever self-hosted behind a different/untrusted proxy).
