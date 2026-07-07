import type { MetadataRoute } from "next";
import { getEventService } from "@/lib/services";
import { getSiteUrl } from "@/lib/site-url";
import { EVENT_STATUS } from "@/constants/event";

// Lists live published events — must not be statically prerendered at build time.
export const dynamic = "force-dynamic";

/** Lists every published event's canonical `/e/[slug]` URL — paginates through
 *  `listEvents(PUBLISHED)` (the same public, zero-scan query the root page and admin dashboard
 *  use) rather than assuming a single page's worth of events. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();
  const entries: MetadataRoute.Sitemap = [{ url: siteUrl, changeFrequency: "daily", priority: 1 }];

  let cursor: string | undefined;
  do {
    const page = await getEventService().listEvents(EVENT_STATUS.PUBLISHED, { cursor, limit: 100 });
    for (const event of page.items) {
      entries.push({
        url: `${siteUrl}/e/${event.slug}`,
        lastModified: event.startsAt,
        changeFrequency: "weekly",
        priority: 0.8,
      });
    }
    cursor = page.nextCursor;
  } while (cursor);

  return entries;
}
