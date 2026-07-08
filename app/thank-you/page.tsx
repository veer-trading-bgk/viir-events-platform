import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarPlus, CheckCircle2, MessageCircle } from "lucide-react";
import { getPublicEventBySlug } from "@/lib/get-public-event";
import { getPublicSiteSettings } from "@/lib/public-settings";
import { formatInTimezone, getTimezoneOffsetLabel } from "@/lib/timezone";
import { buildGoogleCalendarUrl } from "@/lib/calendar";
import { resolveAnalyticsConfig } from "@/lib/analytics/resolve-config";
import { ANALYTICS_EVENT } from "@/lib/analytics/events";
import { Button } from "@/components/ui/button";
import { SiteHeader } from "@/components/landing/site-header";
import { SiteFooter } from "@/components/landing/site-footer";
import { AnalyticsProvider } from "@/components/analytics/analytics-provider";
import { TrackedLink } from "@/components/analytics/tracked-link";

interface ThankYouPageProps {
  searchParams: { event?: string };
}

export default async function ThankYouPage({ searchParams }: ThankYouPageProps) {
  const slug = searchParams.event;
  if (!slug) redirect("/");

  const lookup = await getPublicEventBySlug(slug);
  if (lookup.status !== "found") redirect("/");

  const { event } = lookup;
  const settings = await getPublicSiteSettings();

  const dateLabel = formatInTimezone(event.startsAt, event.timezone, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  const timeLabel = formatInTimezone(event.startsAt, event.timezone, {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  });
  const offsetLabel = getTimezoneOffsetLabel(event.timezone, new Date(event.startsAt));

  const venueLabel = event.venue
    ? event.venue.type === "online"
      ? (event.venue.platform ?? "Online")
      : [event.venue.name, event.venue.city].filter(Boolean).join(", ")
    : null;

  const googleCalendarUrl = buildGoogleCalendarUrl({
    title: event.title,
    description: event.shortDescription ?? event.title,
    location: venueLabel ?? "",
    startsAt: event.startsAt,
    endsAt: event.endsAt,
  });
  const { gaId, gtmId } = resolveAnalyticsConfig(settings);

  return (
    <div className="theme-signal flex min-h-screen flex-col bg-background text-foreground">
      <AnalyticsProvider gaId={gaId} gtmId={gtmId} />
      <SiteHeader siteName={settings?.siteName ?? "Viir Trading"} />

      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-14 sm:px-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10">
            <CheckCircle2 className="h-9 w-9 text-primary" aria-hidden="true" />
          </div>
          <h1 className="font-display text-3xl font-bold">You're registered!</h1>
          <p className="max-w-md text-muted-foreground">
            You're confirmed for <span className="font-medium text-foreground">{event.title}</span>.
          </p>
        </div>

        <div className="mt-10 space-y-3 rounded-2xl border border-border bg-card p-6">
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Date</span>
            <span className="font-medium text-foreground">{dateLabel}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-muted-foreground">Time</span>
            <span className="font-medium text-foreground">
              {timeLabel} ({offsetLabel})
            </span>
          </div>
          {venueLabel && (
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">{event.venue?.type === "online" ? "Online via" : "Venue"}</span>
              <span className="font-medium text-foreground">{venueLabel}</span>
            </div>
          )}
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <Button asChild variant="outline" className="border-border bg-transparent text-foreground hover:bg-secondary">
            <TrackedLink
              href={`/api/calendar/${event.slug}`}
              download
              eventName={ANALYTICS_EVENT.CALENDAR_DOWNLOAD}
              eventParams={{ method: "ics", event_id: event.id }}
            >
              <CalendarPlus className="mr-2 h-4 w-4" aria-hidden="true" />
              Download .ics
            </TrackedLink>
          </Button>
          <Button asChild variant="outline" className="border-border bg-transparent text-foreground hover:bg-secondary">
            <TrackedLink
              href={googleCalendarUrl}
              target="_blank"
              rel="noopener noreferrer"
              eventName={ANALYTICS_EVENT.CALENDAR_DOWNLOAD}
              eventParams={{ method: "google", event_id: event.id }}
            >
              <CalendarPlus className="mr-2 h-4 w-4" aria-hidden="true" />
              Add to Google Calendar
            </TrackedLink>
          </Button>
        </div>

        <div className="mt-8 flex gap-3 rounded-2xl border border-border bg-card p-6">
          <MessageCircle className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
          <p className="text-sm leading-relaxed text-muted-foreground">
            We'll send your joining instructions to the WhatsApp number you registered with closer to the event.
          </p>
        </div>

        <div className="mt-8 space-y-3">
          <h2 className="font-display text-lg font-semibold text-foreground">Next steps</h2>
          <ul className="space-y-2 text-sm text-muted-foreground">
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              Save the date to your calendar using the buttons above.
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              Keep an eye on WhatsApp for your joining details.
            </li>
            <li className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              Come back to the{" "}
              <Link href={`/e/${event.slug}`} className="text-primary underline">
                event page
              </Link>{" "}
              anytime for details.
            </li>
          </ul>
        </div>
      </main>

      <SiteFooter settings={settings} />
    </div>
  );
}
