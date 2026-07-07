# GA4 & Google Tag Manager Setup — Viir Trading Events Platform (V2)

| | |
|---|---|
| **Document** | GA4_SETUP.md |
| **Purpose** | Get GA4 and GTM correctly configured and verified before launch |
| **Depends on** | `docs/ANALYTICS.md` §2–§3 (the full event catalog and architecture), `.env.production.example` / `.env.staging.example` |

---

## 1. How this app decides which GA4/GTM IDs to use

Both are resolved by `lib/analytics/resolve-config.ts` with the same precedence: **Site
Settings wins if set, the environment variable is the fallback.** Concretely:

| Source | Where | Wins when |
|---|---|---|
| `/admin/settings` (Super Admin only) | `PublicSiteSettings.defaultGa4Id` / `defaultGtmId` | Set to a non-empty value |
| `NEXT_PUBLIC_GA4_MEASUREMENT_ID` / `NEXT_PUBLIC_GTM_CONTAINER_ID` (env var) | Vercel environment variables | Site Settings field is empty |
| Neither set | — | No GA4/GTM script loads at all — not an error, just no analytics until one is configured |

This means GA4/GTM can be turned on, changed, or turned off **without a redeploy** by an admin
using `/admin/settings` — the env var route exists mainly for "configured from day one, before
anyone's logged into the admin UI yet." Pick one approach per environment and be consistent
about which is authoritative, so nobody edits the env var and wonders why nothing changed
(Settings would still be winning).

## 2. Creating the GA4 property

1. [Google Analytics](https://analytics.google.com) → Admin → **Create property** → name it
   (e.g. "Viir Trading Events Platform"), set the correct time zone/currency for the business.
2. Under that property, add a **Web** data stream, pointed at the production domain (e.g.
   `https://webinar.viirtrading.com`).
3. Copy the **Measurement ID** shown (`G-XXXXXXXXXX` format).
4. Set it as `NEXT_PUBLIC_GA4_MEASUREMENT_ID` (§1 — or in `/admin/settings` instead, per your
   chosen precedence) for the relevant environment.
5. **Recommended:** create a **separate** GA4 property (or at least a separate data stream) for
   staging, so QA/tester traffic doesn't mix into production reporting. Point staging's env var
   or Site Settings at that property's Measurement ID instead.

## 3. Creating the GTM container

GTM is optional — GA4 and Meta Pixel both work independently of it (`docs/ANALYTICS.md` §3). Set
it up if the marketing team wants to add third-party tags later without a code deploy.

1. [Google Tag Manager](https://tagmanager.google.com) → Create Account → name it, create a
   **Web** container for the production domain.
2. Copy the **Container ID** (`GTM-XXXXXXX` format).
3. Set it as `NEXT_PUBLIC_GTM_CONTAINER_ID` (or via `/admin/settings`).
4. Unlike a typical GTM setup, you do **not** need to paste GTM's `<script>`/`<noscript>`
   snippets into the codebase — `@next/third-parties`'s `<GoogleTagManager>` component
   (`components/analytics/analytics-provider.tsx`) already handles container injection correctly
   for Next.js's rendering model. Do not add a second, manual GTM snippet anywhere; that would
   load the container twice.

## 4. Custom events — what's already wired up

Every event this platform fires is centralized in `lib/analytics/events.ts` (`ANALYTICS_EVENT`)
and dispatched through `track()` — nothing to configure in code. Full catalog and exact trigger
conditions: `docs/ANALYTICS.md` §2. Summary of what you'll see arrive in GA4:

`page_view`, `view_event`, `begin_registration`, `registration_success`,
`duplicate_registration`, `registration_failed`, `calendar_download`, `outbound_click`,
`exception` (error monitoring — see `docs/ANALYTICS.md` §8). `ebook_download` is reserved but
not yet fireable (no e-book resource exists in the product yet).

**What to configure on the GA4 side (not code — GA4 UI):**

1. Admin → Events → confirm `registration_success` and `duplicate_registration` appear after
   your first test submissions (§6) — GA4 only lists an event once it's actually been received
   at least once.
2. Admin → Events → toggle **Mark as conversion** on `registration_success` (this is the
   platform's actual "a person registered" signal — treat it as the primary conversion event for
   any GA4 conversion-based reporting or Google Ads conversion import).
3. If GTM is in use, configure any additional tags/triggers/variables **inside the GTM UI** —
   see `docs/ANALYTICS.md` §3 for the recommended Data Layer Variables (`event_id`, `event_title`,
   `event_type`, `reason`, `method`, `destination`, `platform`) already being pushed on
   `window.dataLayer` for exactly this purpose.

## 5. DebugView

Use GA4's DebugView to confirm events are arriving with the right parameters **before** trusting
standard reporting (which has a processing delay).

1. Enable debug mode for your own browser session — easiest method: install the
   [Google Analytics Debugger](https://chromewebstore.google.com/detail/google-analytics-debugger/jnkmfdileelhofjcijamephohjechhna)
   Chrome extension and turn it on, or append `?gtm_debug=x` to the URL if testing via GTM.
2. GA4 → Admin → **DebugView**. With the extension active, load the live event page in another
   tab — you should see a live stream of events land in DebugView within seconds.
3. Click into a `registration_success` (or any) event in DebugView and confirm its parameters
   match what `docs/ANALYTICS.md` §2 documents (e.g. `event_id` present and non-empty).
4. Turn the debug extension off once verification is done — it should not stay enabled for real
   visitor sessions (it flags every hit as debug traffic, which some reports exclude).

## 6. Validation walkthrough (do this before launch)

1. Open the live (or Preview/staging) event page with DebugView open (§5) and, separately, the
   Meta Pixel Helper extension and browser DevTools console open.
2. Load `/e/[slug]` → confirm `page_view` and `view_event` land in DebugView.
3. Focus the registration form's first field → confirm `begin_registration` lands.
4. Submit a real (test) registration → confirm `registration_success` lands with a plausible
   `event_id`, and that you land on `/thank-you`.
5. Resubmit the same form (or reload and resubmit) → confirm `duplicate_registration` fires
   instead of a second `registration_success` — this is the idempotency behavior working
   correctly, not a bug.
6. Click a footer/social/venue-map link → confirm `outbound_click` fires with the right
   `destination`.
7. Download the `.ics` file or click "Add to Google Calendar" on the Thank You page → confirm
   `calendar_download` fires with the right `method`.
8. Check the browser console for **any** Content-Security-Policy violation mentioning
   `googletagmanager.com`, `google-analytics.com`, or a GTM-added tag's own domain — if GTM was
   just configured with a brand-new third-party tag, this is the most common reason it silently
   doesn't fire (see `docs/DEPLOYMENT.md` §10 for the fix: add the domain to
   `CONTENT_SECURITY_POLICY` in `next.config.mjs` and redeploy).
9. If GTM is in use, open GTM's own **Preview** mode (Tag Manager → your container → Preview,
   enter the site URL) alongside DebugView — this shows exactly which GTM tags fired for each of
   the events above, independent of GA4's own view of the same data.

## 7. Launch-day checklist for this section

- [ ] GA4 property + Web data stream created, Measurement ID set for Production (and a separate
      one for staging, recommended).
- [ ] `registration_success` marked as a conversion event in GA4.
- [ ] GTM container created and ID set, if GTM is wanted at launch (optional).
- [ ] Full validation walkthrough (§6) completed against staging/Preview with DebugView open.
- [ ] No CSP console errors observed during the walkthrough.
- [ ] Debug/preview modes turned off before real visitor traffic starts.
