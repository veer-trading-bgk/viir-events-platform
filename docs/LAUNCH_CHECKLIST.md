# Launch Checklist — Viir Trading Events Platform (V2)

| | |
|---|---|
| **Document** | LAUNCH_CHECKLIST.md |
| **Purpose** | The complete, step-by-step path from "nothing provisioned" to "live and monitored" — five stages: Before Deployment, Deployment, Verification, Rollback, Monitoring |
| **Depends on** | `docs/AWS_SETUP.md`, `docs/VERCEL_SETUP.md`, `docs/META_SETUP.md`, `docs/GA4_SETUP.md`, `docs/DEPLOYMENT.md`, `docs/RUNBOOK.md` |

> Each stage below assumes the previous one is complete. Stages 1–2 happen once per environment
> (production, and separately for staging); Stage 3 happens after every deploy, not just the
> first; Stages 4–5 are standing operational procedure, not one-time steps.

---

## Stage 1 — Before deployment

Everything in this stage must be true **before** you connect the repository to Vercel or push to
a production branch. Treat it as a hard gate, not a suggestion — several items here (the AWS
credential setup in particular) are much more annoying to fix after real traffic exists.

### 1.1 Infrastructure provisioned

- [ ] DynamoDB table created with `PK`/`SK` + `GSI1`/`GSI2`/`GSI3` exactly as specified in
      `docs/AWS_SETUP.md` §2; on-demand billing; Point-in-Time Recovery enabled; TTL enabled on
      the `ttl` attribute.
- [ ] A **separate** DynamoDB table provisioned for staging, if staging is being used
      (`docs/AWS_SETUP.md` §2, `.env.staging.example`) — never share production's table.
- [ ] Authentication path decided and provisioned (`docs/AWS_SETUP.md` §3): either a scoped IAM
      user + access key per environment, or Vercel's AWS OIDC federation. Confirmed the IAM
      policy has no `dynamodb:Scan` permission.
- [ ] Vercel project created and connected to the repository (`docs/VERCEL_SETUP.md` §1).

### 1.2 Environment variables

- [ ] Every variable in `.env.production.example` set in Vercel's **Production** scope; every
      variable in `.env.staging.example` set in **Preview** scope (`docs/VERCEL_SETUP.md` §2).
- [ ] `SESSION_SECRET` set, long and random (`openssl rand -hex 32`), and **different** between
      Production and Preview/staging.
- [ ] `AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY`/`DYNAMODB_ENDPOINT` are **NOT** set in
      Production (those are local-dev-only; production must use the IAM role/user from §1.1).
- [ ] `NEXT_PUBLIC_SITE_URL` set to the real production domain (Production scope) and the actual
      staging/preview URL (Preview scope).
- [ ] `DYNAMODB_TABLE_NAME` points at the correct, distinct table per scope.

### 1.3 Domain & package hygiene

- [ ] Domain attached in Vercel, DNS pointed correctly (`docs/VERCEL_SETUP.md` §5) — HTTPS
      certificate issues automatically once DNS resolves; nothing else to configure.
- [ ] **Resolve the two committed lockfiles** (`package-lock.json` and `yarn.lock` both present
      — `docs/VERCEL_SETUP.md` §7): pick one package manager and delete the other lockfile
      before this becomes a long-running production project. Not a hard blocker for a first
      deploy, but flagged here so it doesn't get forgotten once the site is live and busy.
- [ ] (Optional but recommended) Pin a Node version via an `engines` field in `package.json`
      (`docs/VERCEL_SETUP.md` §8).

### 1.4 Third-party integrations

- [ ] **Meta Pixel ID verified** — this is the single highest-priority item in this whole
      checklist. See `docs/META_SETUP.md` §0: confirm the hardcoded fallback Pixel ID
      (`688142610680548`) actually belongs to Viir Trading before launch, and set
      `NEXT_PUBLIC_META_PIXEL_ID`/`META_PIXEL_ID` explicitly regardless.
- [ ] `META_ACCESS_TOKEN` set, if server-side CAPI is wanted at launch (optional — safe to add
      later; see `docs/META_SETUP.md` §3).
- [ ] `META_TEST_EVENT_CODE` verified **absent** from Production env vars (`docs/META_SETUP.md`
      §5) — it should only ever have been set temporarily in staging/Preview.
- [ ] GA4 property + data stream created, Measurement ID set (`docs/GA4_SETUP.md` §2).
- [ ] GTM container created and ID set, if wanted at launch (`docs/GA4_SETUP.md` §3 — optional).

---

## Stage 2 — Deployment

Do these in order. Each step assumes the previous one succeeded.

1. **First push.** With Stage 1 fully complete, push the production branch (or merge to it).
   Vercel builds and deploys automatically. Watch the build logs — a TypeScript error will fail
   the build outright (`next.config.mjs`'s `ignoreBuildErrors: false`, deliberate since the
   Final Milestone hardening pass); this is expected behavior, not a config problem to work
   around.
2. **Confirm the deploy is live and not 500ing.** `GET /robots.txt` (static, no DynamoDB
   dependency — confirms the app is serving at all), then `GET /api/settings/public` (confirms
   DynamoDB is actually reachable with the credentials from Stage 1.1). See `docs/RUNBOOK.md` §1
   for the full health-check sequence.
3. **Create the first `super_admin` account.** There is no public sign-up by design
   (`PERMISSION.MANAGE_ADMINS` — only an existing super_admin can create more). For a brand-new
   table, insert the first `AdminUser` item directly via a one-off script using
   `hashPassword()` from `lib/auth/password.ts` — see `docs/RUNBOOK.md` §3 ("Creating the first
   admin") for the exact procedure. Run this with production credentials, never by hand-crafting
   a password hash.
4. **Log in and configure Site Settings.** `/admin/login` → `/admin/settings` → fill in site
   name, contact email/phone, social links, compliance disclaimer, default SEO/OG image, and
   (optionally) GA4/GTM IDs if you're using Site-Settings-driven config instead of env vars
   (`docs/GA4_SETUP.md` §1). The public footer/compliance text stays blank until this step —
   expected, not a bug.
5. **Create real content.** At least one Venue, one Speaker, and one Event, with the Event set
   to `published`. Nothing on the public site has real data to show until this exists.
6. **Confirm SEO surface.** `GET /robots.txt` and `GET /sitemap.xml` both reachable and pointing
   at the correct production domain, listing the event(s) just created.

Deployment is now technically live. Do not treat it as launched — proceed to Stage 3 first.

---

## Stage 3 — Verification

Run this full smoke test after **every** production deploy, not just the first — it's cheap
relative to the cost of a broken registration flow going unnoticed.

### 3.1 Core funnel

- [ ] **Public registration:** load the published event's `/e/[slug]` page, submit the
      registration form with a real (test) email/phone, confirm redirect to `/thank-you` with
      correct event/date/time/venue details.
- [ ] **Duplicate submission:** resubmit the same form (or reload and resubmit) — confirm it
      doesn't create a second registration and doesn't error visibly to the visitor.
- [ ] **Capacity enforcement:** for a test event with `capacity` set, confirm registering past
      capacity returns a clear "this event is full" message, not a generic error.
- [ ] **Calendar download:** confirm both "Download .ics" and "Add to Google Calendar" on the
      Thank You page produce a correct file/link.

### 3.2 Admin & permissions

- [ ] **Admin login:** log in with a real admin account; confirm the CSRF cookie is set and a
      mutating action (e.g., editing an event) succeeds.
- [ ] **Permission boundaries:** if roles other than `super_admin` exist, confirm a
      `marketing_analyst`/`viewer` account cannot see admin-mutation buttons **and** that hitting
      the underlying API directly (not just hiding the UI) is rejected with `403`.
- [ ] **CSV export:** export registrations for a real event; confirm the file opens correctly
      and includes the `utm_source`/`utm_medium`/`utm_campaign` columns.
- [ ] **Admin Analytics:** confirm `/admin` shows non-zero, correct-looking Top Performing
      Events / Registrations by Campaign, and `/admin/analytics` shows a real Source/UTM/Trend
      breakdown for the test event created above.

### 3.3 Security & performance

- [ ] **Security headers:** `curl -I https://yourdomain.com/` and confirm
      `Content-Security-Policy`, `Strict-Transport-Security`, `X-Frame-Options` are present.
- [ ] **Lighthouse (production URL, mobile):** run against the live `/e/[slug]` page; confirm
      Performance/Accessibility/Best Practices/SEO are all in the same range verified in the
      Final Milestone (Performance 98, others 100) — a significant drop signals a
      production-specific regression worth investigating before treating the launch as healthy.

### 3.4 Analytics — full validation walkthroughs

Don't just spot-check these — run the complete walkthroughs in the dedicated setup docs, which
cover deduplication and CSP failure modes that a quick glance won't catch:

- [ ] `docs/META_SETUP.md` §5–§6: Test Events walkthrough and deduplication validation.
- [ ] `docs/GA4_SETUP.md` §6: full DebugView validation walkthrough, including the CSP
      console-error check.

---

## Stage 4 — Rollback

### Rollback criteria — roll back immediately if, after a new deploy:

- Public registration is failing for all/most visitors (not just a targeted rate-limit/capacity
  case).
- Admin login is failing for all admins.
- A security regression is discovered (e.g., a permission check that used to 403 now succeeds).
- Error rates in Vercel logs spike sharply and correlate with the deploy timestamp.

### Do **not** roll back for:

- A single admin's account lockout (self-clears in 15 minutes — see `docs/RUNBOOK.md` §3).
- A GTM tag not firing due to CSP (a config addition, not a rollback situation —
  `docs/DEPLOYMENT.md` §10, `docs/GA4_SETUP.md` §6 item 8).
- Expected-empty Site Settings content on a genuinely fresh deploy (Stage 2 step 4's setup, not
  a regression).

### Rollback procedure

1. Vercel dashboard → Deployments → find the last known-good deployment → **Promote to
   Production**. This is the fastest, safest path — it doesn't touch DynamoDB at all, so it's
   safe even if the bad deploy included a data-affecting bug (the code is rolled back; the data
   is not, and doesn't need to be).
2. **If a bad deploy wrote bad data** (not just bad code): DynamoDB PITR (`docs/AWS_SETUP.md`
   §4) is the recovery path — restore to a **new** table at a point before the bad writes, then
   repoint `DYNAMODB_TABLE_NAME` at it and redeploy. This is a rare, deliberate operation — see
   `docs/RUNBOOK.md`.
3. Rollback never requires touching environment variables unless the rollback target predates a
   since-added required variable — check the target commit's `.env.production.example` if
   rolling back across a large version gap.

---

## Stage 5 — Monitoring

### First 24 hours / first week

- [ ] Watch Vercel Runtime Logs for `unhandled_api_error` and `client_render_error` — either
      appearing at nonzero volume in the first hours after launch warrants investigation before
      it's dismissed as noise.
- [ ] Watch DynamoDB CloudWatch metrics for `ThrottledRequests` during the first real traffic
      spike (e.g., the first ad campaign going live) — on-demand should absorb it, but confirm.
- [ ] Spot-check `registration_failure` log volume/`reason` breakdown daily for the first week —
      a sudden concentration of `rate_limited` may mean either abuse or a legitimate threshold
      that's too tight (see `docs/RUNBOOK.md` §7 for how to tell the two apart).
- [ ] Confirm GA4/Meta reporting volumes are in a sane ballpark relative to the Admin Analytics
      dashboard's registration counts (some divergence is expected and documented — see
      `docs/RUNBOOK.md` §3 — but a wildly different order of magnitude warrants a look).
- [ ] Confirm the first real admin password rotation/second admin account creation works, if
      more than one person needs access.

### Standing procedure (ongoing, not just launch week)

- **Health checks:** no dedicated `/api/health` route exists — use `GET /robots.txt` →
  `GET /api/settings/public` → a real `/e/[slug]` page load, in that order, as a stand-in
  (`docs/RUNBOOK.md` §1). Point an external uptime monitor (UptimeRobot, Better Uptime, etc.) at
  `GET /api/settings/public` — public, cheap, exercises a real DynamoDB read.
- **Logs:** every server-side event is structured JSON (`lib/logger.ts`) — see
  `docs/RUNBOOK.md` §2 for the full table of `message` values worth searching for.
- **DynamoDB:** AWS CloudWatch's built-in table metrics
  (`ConsumedReadCapacityUnits`/`ConsumedWriteCapacityUnits`/`ThrottledRequests`/`SystemErrors`).
- **Backups:** confirm PITR is still enabled periodically (it doesn't need action, but is worth
  a glance after any table-level change) — `docs/AWS_SETUP.md` §4.

---

## Known, deliberately-deferred follow-ups (not launch blockers)

- **ESLint is not configured** (`eslint.ignoreDuringBuilds: true`). Setting this up is real,
  separate work (choosing a config, fixing whatever it flags across the whole codebase) —
  tracked here rather than rushed into a hardening pass.
- **Next.js 15 upgrade** — several `npm audit`-flagged advisories on `next` are fixed only in
  Next 15, not backported to 14.x. Staying on 14.2.35 (latest 14.x patch) was a deliberate
  choice given "no architecture changes" (`docs/DEPLOYMENT.md` §10); schedule the major-version
  migration as its own project with its own test cycle.
- **No automated end-to-end test harness.** Verification to date has been a thorough manual pass
  against a real (local) DynamoDB instance. Standing up a permanent automated E2E suite (a test
  DynamoDB + a running Next server in CI) is a genuine new piece of test infrastructure — a
  deliberate choice to make on its own, not bundled into a hardening/deployment-prep pass.
- **Two committed lockfiles** (Stage 1.3) — not a launch blocker, but should be resolved soon
  after launch rather than indefinitely.
- **Node version unpinned** (Stage 1.3) — low risk, but worth pinning once the actually-tested
  Node major version is confirmed.
