import { redirect } from "next/navigation";
import { getEventService } from "@/lib/services";
import { getPublicSiteSettings } from "@/lib/public-settings";
import { EVENT_STATUS } from "@/constants/event";
import { SiteHeader } from "@/components/landing/site-header";
import { SiteFooter } from "@/components/landing/site-footer";

// Resolves "the current event" from live DynamoDB data on every request (capacity/status can
// change at any time) — must not be statically prerendered at build time.
export const dynamic = "force-dynamic";

/**
 * Root `/` is where existing ad traffic and bookmarks already point — rather than render its
 * own copy of the landing page, it resolves the soonest upcoming published event (the same
 * `listByStatus` query, ascending by `startsAt`, that already powers the admin dashboard and
 * event list — see dynamodb-event.repository.ts) and redirects to its canonical `/e/[slug]` URL.
 * That URL is what's shareable, indexable, and campaign-linkable per event; `/` stays a stable
 * entry point that always finds "the current thing" for however many events exist.
 */
export default async function RootPage() {
  const upcoming = await getEventService().listEvents(EVENT_STATUS.PUBLISHED, { limit: 1 });
  const nextEvent = upcoming.items[0];

  if (nextEvent) {
    redirect(`/e/${nextEvent.slug}`);
  }

  const settings = await getPublicSiteSettings();

  return (
    <div className="theme-signal flex min-h-screen flex-col bg-background text-foreground">
      <SiteHeader siteName={settings?.siteName ?? "Viir Trading"} />
      <div className="flex flex-1 flex-col items-center justify-center gap-2 px-4 text-center">
        <h1 className="font-display text-2xl font-bold">No events are open for registration right now</h1>
        <p className="text-muted-foreground">Please check back soon.</p>
      </div>
      <SiteFooter settings={settings} />
    </div>
  );
}
