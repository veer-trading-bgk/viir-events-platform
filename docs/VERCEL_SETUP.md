# Vercel Setup — Viir Trading Events Platform (V2)

| | |
|---|---|
| **Document** | VERCEL_SETUP.md |
| **Purpose** | Get this repository from "code on GitHub" to a live Vercel deployment, correctly configured per environment |
| **Depends on** | `docs/AWS_SETUP.md` (the credentials/table this section wires in) |
| **Companion** | `.env.example` / `.env.staging.example` / `.env.production.example` |

---

## 1. Project creation

1. Push this repository to GitHub (or GitLab/Bitbucket) if it isn't already hosted there —
   Vercel deploys from a connected Git repository, not a manual upload.
2. Vercel dashboard → **Add New… → Project** → import the repository.
3. Framework preset: **Next.js** — Vercel auto-detects this from `next.config.mjs`/`package.json`;
   no manual override needed.
4. **Build command:** leave as the default (`next build`). **Output directory:** leave as the
   default (Next.js's own `.next`). **Install command:** leave as the default — see §7 on the
   two lockfiles currently present in this repo before your first deploy.
5. **Root directory:** leave as `.` (this repo has a single Next.js app at its root, not a
   monorepo layout).
6. Do not deploy yet — set environment variables first (§2), otherwise the first build will fail
   or (worse) succeed with `SESSION_SECRET` unset and 500 on every page that touches a session.

## 2. Environment variables

Vercel → Project → Settings → Environment Variables. Each variable is scoped to one or more of
**Production**, **Preview**, and **Development** — this is how one Vercel project safely serves
both production and staging/preview traffic with different values.

| Scope in Vercel | Corresponds to | Values from |
|---|---|---|
| Production | The real, live site (the connected production branch — typically `main`/`master`) | `.env.production.example` |
| Preview | Every other branch/PR gets its own preview URL; treat this as your staging target if you don't run a separate Vercel project for staging | `.env.staging.example` |
| Development | `vercel dev` (rarely used here — most local dev is plain `next dev`, see `docs/HANDOVER.md`) | `.env.example` |

Enter every variable listed in the relevant `.env.*.example` file, one at a time, selecting the
correct scope checkbox(es). Do **not** paste an entire `.env` file's contents into a single
"raw" field unless you've confirmed Vercel is parsing it as separate key/value pairs — verify
each variable individually shows up correctly under Settings → Environment Variables afterward.

**Critical checks before the first deploy:**
- `SESSION_SECRET` is set, and is a **different** value in Production vs. Preview.
- `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` are **NOT** set in Production (see
  `docs/AWS_SETUP.md` §3 — production authenticates via a scoped IAM user's key entered here
  *if* you're not using OIDC federation, which is a different, legitimate case — but if you are
  using DynamoDB Local's dummy local/local pair anywhere in Production or Preview, that's a
  mistake, not a valid config).
- `NEXT_PUBLIC_SITE_URL` matches the actual domain that scope serves (the real production domain
  for Production; the actual `*.vercel.app` or staging subdomain for Preview).
- `DYNAMODB_TABLE_NAME` points at a **different** table for Production vs. Preview/staging (see
  `docs/AWS_SETUP.md` §2) — sharing one table between them means a tester's throwaway
  registration lands in the real production data.

A changed environment variable requires a **redeploy** to take effect — Vercel does not hot-reload
running functions when you edit a variable in the dashboard.

## 3. Preview deployments

Every pull request and every push to a non-production branch gets its own unique preview URL
automatically — no configuration needed beyond having the repository connected. This is the
natural staging mechanism for this project, since there's no separate staging infrastructure or
branch-based CD pipeline defined in the repo (`docs/HANDOVER.md` §12 — "no `vercel.json`, no
CI/CD config checked in").

- Preview deployments use whatever environment variables are scoped to **Preview** (§2) — this
  is what makes `.env.staging.example`'s values (a separate DynamoDB table, a test Meta Pixel,
  etc.) actually take effect.
- Share a preview URL for stakeholder review or QA before merging — it's a fully working
  deployment, not a static mockup, so registrations submitted against it are real writes to
  whatever table Preview is pointed at.
- If you want a **stable** staging URL (rather than a new one per PR), either always preview the
  same long-lived branch (e.g. `staging`) and bookmark that branch's preview URL, or provision a
  second, separate Vercel project pointed at the same repository/branch with its own domain —
  the second approach is cleaner if staging needs to be shared externally on a memorable URL.

## 4. Production deployments

- Set the **Production Branch** (Settings → Git) to whichever branch should represent "live"
  (typically `main` or `master` — check which this repo actually uses before assuming).
  Every push to that branch deploys to Production automatically.
- Production deployments use **Production**-scoped environment variables (§2).
- Deploys are atomic — a deploy either fully replaces the previous one or the build fails and
  the previous deployment keeps serving traffic. There is no partial-rollout window to worry
  about.
- **Rollback:** Vercel dashboard → Deployments → find the last known-good deployment → **Promote
  to Production**. This is the fastest, safest rollback path — it doesn't touch DynamoDB, so
  it's safe even if the bad deploy included a data-affecting bug (the code is rolled back; the
  data is not, and does not need to be — see `docs/DEPLOYMENT.md` §7).

## 5. Custom domains & HTTPS

1. Settings → Domains → add the production domain (e.g. `webinar.viirtrading.com`).
2. Vercel shows the DNS record(s) to add at your registrar/DNS provider (typically a `CNAME` to
   `cname.vercel-dns.com`, or an `A` record if pointing the apex domain) — add them there.
3. Once DNS resolves, Vercel provisions and auto-renews a TLS certificate — there is nothing
   further to configure for HTTPS. `Strict-Transport-Security` is already sent by
   `next.config.mjs` (see `docs/DEPLOYMENT.md` §10), so once a browser has loaded the site once
   over HTTPS it will refuse to downgrade to HTTP for the `max-age` window.
4. If staging needs its own domain rather than a `*.vercel.app`/PR-preview URL, add a second
   domain (e.g. `staging.webinar.viirtrading.com`) scoped to the branch/environment serving
   staging — same DNS procedure.
5. Set `NEXT_PUBLIC_SITE_URL` for each scope to match the domain actually attached to it (§2) —
   a mismatch here doesn't break functionality but produces wrong canonical URLs/sitemap entries/
   JSON-LD.

## 6. Cache settings

- **Static assets** (`_next/static/*`, images, fonts): Vercel's CDN caches these at the edge
  automatically based on Next.js's own build-time immutable filenames (content-hashed) — no
  manual cache configuration needed or present in this repo.
- **API routes and dynamic pages:** `lib/api/security-headers.ts` sets `Cache-Control: no-store`
  on every JSON API response (Final Milestone hardening — see `docs/DEPLOYMENT.md`), so
  registration/admin data is never cached, by design. Public dynamic pages (`/`, `/e/[slug]`,
  `/sitemap.xml`) declare `export const dynamic = "force-dynamic"` and are rendered fresh per
  request — also not cached, since event/capacity/registration-count data changes in real time.
- **Do not** add a global `Cache-Control` override (via `next.config.mjs` `headers()` or a
  Vercel-level cache rule) without checking which routes it would touch — this app deliberately
  serves its data-bearing routes uncached; only static assets should ever be cached, and Next.js
  already handles that correctly by default.
- **ISR (Incremental Static Regeneration)** is not used anywhere in this app — every
  data-dependent route is either `force-dynamic` or a plain API route. There is nothing to
  configure or invalidate here.

## 7. Before your first deploy: resolve the two lockfiles

This repository currently has **both** `package-lock.json` and `yarn.lock` committed. Vercel
auto-detects the package manager from whichever lockfile(s) it finds, and having both present
risks the install step using a different one than whichever a developer's local `npm install`/
`yarn install` most recently produced — meaning what gets installed on Vercel could silently
diverge from what's been tested locally. Before relying on this project long-term:

1. Decide on one package manager (this repo's `package.json` doesn't declare a `packageManager`
   field, so either is currently "valid" — pick whichever the team actually uses day to day).
2. Delete the other lockfile.
3. Optionally pin the choice explicitly by adding a `"packageManager"` field to `package.json`
   (e.g. `"packageManager": "npm@10.x.x"`), which Vercel and Corepack both respect.

This isn't a hard blocker for a first deploy (Vercel will still successfully install and build
either way), but it should be resolved before this becomes a long-running production project —
see the Phase 8 deployment report for this flagged as a dependency-hygiene item.

## 8. Node.js version

No `engines` field is currently set in `package.json`, so Vercel uses its platform default
(whatever the current LTS is at deploy time). This has worked so far, but means a Vercel
platform-side default bump could theoretically change the Node version this app runs on without
any change in this repo. Consider pinning explicitly once you've confirmed which Node major
version this app has actually been tested against, e.g.:

```json
"engines": { "node": "20.x" }
```
