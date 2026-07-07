import { getPublicEnv } from "@/config/env";

/** Falls back to the domain already hardcoded as `event_source_url` in
 *  app/api/meta-capi/route.ts — the real production origin — when `NEXT_PUBLIC_SITE_URL` isn't
 *  set (e.g. local dev). Used for canonical URLs, sitemap/robots, and JSON-LD. */
export function getSiteUrl(): string {
  return getPublicEnv().NEXT_PUBLIC_SITE_URL ?? "https://webinar.viirtrading.com";
}
