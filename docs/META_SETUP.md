# Meta (Facebook) Pixel & Conversions API Setup — Viir Trading Events Platform (V2)

| | |
|---|---|
| **Document** | META_SETUP.md |
| **Purpose** | Get Meta Pixel + server-side Conversions API (CAPI) correctly configured and verified before launch |
| **Depends on** | `docs/ANALYTICS.md` §4–§5 (how the integration is built), `.env.production.example` / `.env.staging.example` |

---

## 0. Before anything else: verify the Pixel ID

**This is the single most important step in this document.** `app/layout.tsx` and
`lib/analytics/meta-capi-server.ts` both fall back to a hardcoded Pixel ID
(`688142610680548`) if `NEXT_PUBLIC_META_PIXEL_ID`/`META_PIXEL_ID` are unset. This was carried
forward as a "safe default" matching a pattern used elsewhere in this codebase (e.g. the
production site URL also has a hardcoded fallback), on the assumption that it's V1's real,
already-in-use production Pixel ID.

**Confirm this before launch:**

1. Log into [Meta Events Manager](https://business.facebook.com/events_manager) with the
   account that manages Viir Trading's ads.
2. Find the Pixel with ID `688142610680548`. Confirm it belongs to Viir Trading and is the
   Pixel currently receiving traffic from the live V1 site (if V1 is still up) or the one the
   marketing team intends to use going forward.
3. If it's correct: you can rely on the fallback, but **set `NEXT_PUBLIC_META_PIXEL_ID` and
   `META_PIXEL_ID` explicitly anyway** (§2) — an explicit value in Vercel is self-documenting and
   survives someone refactoring the fallback out later; don't depend on a hardcoded value being
   discoverable months from now.
4. If it's wrong, unrecognized, or you can't confirm ownership: **do not launch** until this is
   resolved. A wrong Pixel ID silently sends every visitor's PageView/ViewContent/Lead/
   CompleteRegistration events — including hashed PII — to an account Viir Trading doesn't
   control or that isn't the one ad campaigns are actually measured against. This is a data
   correctness and, depending on whose Pixel it actually is, a privacy concern.

## 1. Creating/locating the Pixel

If Viir Trading doesn't already have a Pixel (or you're setting up a fresh one for this
platform rather than reusing V1's):

1. Meta Events Manager → Connect Data Sources → **Web** → Meta Pixel → Connect.
2. Name it clearly (e.g. "Viir Trading Events Platform") and note the Pixel ID it generates.
3. Set that ID as `NEXT_PUBLIC_META_PIXEL_ID` and `META_PIXEL_ID` (§2) — both should be the
   **same** Pixel ID; one drives the browser-side snippet, the other the server-side CAPI call,
   and they must match for Meta to treat them as the same data source.

## 2. Where to set it

Per `.env.production.example` / `.env.staging.example`:

| Variable | Used by | Notes |
|---|---|---|
| `NEXT_PUBLIC_META_PIXEL_ID` | `app/layout.tsx` (browser Pixel init) | Public — this is visible in every page's HTML source, same as any Pixel ID always is. |
| `META_PIXEL_ID` | `lib/analytics/meta-capi-server.ts` (server-side CAPI) | Should be identical to the value above. |
| `META_ACCESS_TOKEN` | Same file | **Secret — server-only, never `NEXT_PUBLIC_`.** See §3. |
| `META_TEST_EVENT_CODE` | Same file | Optional, temporary — see §5. Must be unset in real production. |

Set these in Vercel per `docs/VERCEL_SETUP.md` §2, scoped to the right environment. Alternately,
GA4/GTM (not Meta Pixel) can be reconfigured post-launch via `/admin/settings` — Meta Pixel
specifically is **not** settings-driven; it's initialized once from the env var alone
(`lib/analytics/resolve-config.ts`'s docstring explains why: avoiding a page initializing `fbq`
against one Pixel ID while later calling `fbq('track', ...)` against a different one).

## 3. Access Token (for server-side CAPI)

CAPI is optional at launch — if `META_ACCESS_TOKEN` is unset, calls no-op gracefully
(`{ success: false, skipped: "not_configured" }`, logged as `meta_capi_not_configured`, and the
visitor's registration is never blocked either way). Set it up when ready for ad-blocker/ITP-
resilient conversion tracking:

1. Meta Events Manager → your Pixel → **Settings** tab → **Conversions API** section →
   **Generate access token** (this creates a long-lived system-user token scoped to this Pixel).
2. Copy it into `META_ACCESS_TOKEN` in Vercel (Production and/or Preview/staging scope) — **never**
   commit this value to the repository or put it in a `NEXT_PUBLIC_` variable.
3. Treat it like any other secret: if it's ever exposed (committed, logged, pasted somewhere
   public), regenerate it from the same Conversions API settings page and update Vercel.

## 4. What gets sent, and how it's protected

See `docs/ANALYTICS.md` §5 for the full implementation detail. Summary relevant to setup/launch:

- Only two events are mirrored server-side: `Lead` (on `begin_registration`) and
  `CompleteRegistration` (on a genuinely new registration, `POST /api/register` → `201`).
- PII fields (`phone`, `email`, `name`, `city`) are SHA-256 hashed before being sent
  (`buildCapiUserData` in `lib/analytics/meta-capi-server.ts`) — this is Meta's own requirement
  for the Conversions API, already implemented, nothing to configure.
- `fbp`/`fbc`/IP/user-agent are sent unhashed, per Meta's specification (these aren't PII in the
  same sense and Meta explicitly says not to hash them).
- A CAPI failure is always logged (`meta_capi_failed`) and never surfaces to or blocks the
  visitor — verified in the Final Milestone hardening pass.

There is nothing to additionally configure for this — it's implemented, not a setup step. This
section exists so whoever is verifying the launch understands what's actually leaving the
server before they check Test Events (§5).

## 5. Test Events (verify before removing)

1. Meta Events Manager → your Pixel → **Test Events** tab. Note the **Test Event Code** shown
   there (looks like `TEST12345`).
2. Set `META_TEST_EVENT_CODE` in **staging/Preview only** — never in real Production (see
   `.env.production.example`). Every CAPI payload automatically includes it while set
   (`sendMetaCapiEvent`), routing those events into the Test Events tab instead of counting as
   real conversions.
3. With the site open in a browser and the Test Events tab open in another, walk the funnel:
   - Load `/e/[slug]` → confirm `PageView` and `ViewContent` appear (both browser Pixel events).
   - Focus the registration form's first field → confirm `Lead` appears (browser **and** a
     server-side entry with a matching `event_id` — Test Events labels server-sourced events
     distinctly).
   - Submit the form successfully → confirm `CompleteRegistration` appears, again with both a
     browser and server entry sharing the same `event_id`.
4. Once every event above shows up correctly and matches between browser/server, remove
   `META_TEST_EVENT_CODE` from that environment (or simply never set it in Production to begin
   with) — a real launch should not have this set, or every real conversion routes to Test
   Events instead of counting.

## 6. Deduplication validation

The browser Pixel and the server CAPI call for the same logical occurrence intentionally share
one `event_id` (`lead_<idempotencyKey>` for `Lead`; the real `registrationId` for
`CompleteRegistration` — see `docs/ANALYTICS.md` §5), which is what Meta uses to dedupe the two
copies of the same event so it isn't double-counted.

**To confirm deduplication is actually working** (do this once, before or shortly after launch):

1. In the Test Events tab (§5) or, post-launch, Events Manager's main **Overview**, look at a
   `Lead` or `CompleteRegistration` event's detail — Meta shows a "Deduplicated" indicator or
   groups the browser + server copies into a single event count when the `event_id`s match.
2. If you see roughly **double** the expected event count (e.g. two `CompleteRegistration`s per
   actual registration) shortly after launch, deduplication isn't matching — check that the
   `Lead`/`CompleteRegistration` `event_id` values genuinely agree between the client dispatch
   (`lib/analytics/track.ts`) and the server call (`app/api/meta-capi/route.ts`) for the same
   occurrence, rather than one of them regenerating a fresh ID.
3. If CAPI is disabled (`META_ACCESS_TOKEN` unset), there is nothing to deduplicate — only the
   browser Pixel fires, and this check doesn't apply until CAPI is turned on.

## 7. Launch-day checklist for this section

- [ ] Pixel ID confirmed correct and owned by Viir Trading (§0).
- [ ] `NEXT_PUBLIC_META_PIXEL_ID` and `META_PIXEL_ID` set explicitly in Production (not relying
      on the hardcoded fallback).
- [ ] `META_ACCESS_TOKEN` set in Production, if CAPI is wanted at launch (optional — safe to add
      later).
- [ ] `META_TEST_EVENT_CODE` is **not** set in Production.
- [ ] Test Events walkthrough (§5) completed successfully in staging/Preview before go-live.
- [ ] Deduplication confirmed (§6) once real or test traffic has flowed through.
