/**
 * Slugs that would collide with a real route if assigned to an event — see
 * `app/events/[slug]/page.tsx` (planned) sitting beside `app/events/page.tsx`, `app/admin/*`,
 * etc. `SlugService` rejects these as candidates before ever checking uniqueness in the
 * database.
 */
export const RESERVED_SLUGS = [
  "admin",
  "api",
  "events",
  "event",
  "register",
  "registration",
  "login",
  "logout",
  "settings",
  "new",
  "edit",
  "thank-you",
  "about",
  "contact",
  "privacy",
  "terms",
  "sitemap",
  "robots",
  "favicon",
  "_next",
] as const;

export const RESERVED_SLUG_SET = new Set<string>(RESERVED_SLUGS);
