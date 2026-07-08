import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicEventBySlug } from "@/lib/get-public-event";
import { getPublicSiteSettings } from "@/lib/public-settings";
import { getSiteUrl } from "@/lib/site-url";
import { resolveAnalyticsConfig } from "@/lib/analytics/resolve-config";
import { SiteHeader } from "@/components/landing/site-header";
import { SiteFooter } from "@/components/landing/site-footer";
import { EventHero } from "@/components/landing/event-hero";
import { RegistrationFlow } from "@/components/landing/registration-flow";
import { AboutSection } from "@/components/landing/about-section";
import { SpeakersSection } from "@/components/landing/speakers-section";
import { VenueSection } from "@/components/landing/venue-section";
import { StickyRegisterBar } from "@/components/landing/sticky-register-bar";
import { EventJsonLd } from "@/components/landing/event-json-ld";
import { AnalyticsProvider } from "@/components/analytics/analytics-provider";
import { ViewEventTracker } from "@/components/analytics/view-event-tracker";

// Seats-remaining and registration-window state must always be current — never statically
// cached — so this renders per-request rather than being prerendered/ISR'd.
export const dynamic = "force-dynamic";

interface EventPageProps {
  params: { slug: string };
}

export async function generateMetadata({ params }: EventPageProps): Promise<Metadata> {
  const lookup = await getPublicEventBySlug(params.slug);
  if (lookup.status !== "found") {
    return { robots: { index: false, follow: false } };
  }

  const { event } = lookup;
  const settings = await getPublicSiteSettings();
  const url = `${getSiteUrl()}/e/${event.slug}`;
  const title = event.metaTitle ?? event.title;
  const description = event.metaDescription ?? event.shortDescription ?? undefined;
  const ogImage = event.heroImageUrl ?? settings?.defaultOgImageUrl ?? undefined;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      type: "website",
      images: ogImage ? [{ url: ogImage }] : undefined,
    },
    twitter: {
      card: ogImage ? "summary_large_image" : "summary",
      title,
      description,
      images: ogImage ? [ogImage] : undefined,
    },
  };
}

export default async function EventLandingPage({ params }: EventPageProps) {
  const lookup = await getPublicEventBySlug(params.slug);

  if (lookup.status === "not_found") {
    notFound();
  }

  const settings = await getPublicSiteSettings();

  if (lookup.status === "cancelled") {
    const { gaId, gtmId } = resolveAnalyticsConfig(settings);
    return (
      <div className="theme-signal flex min-h-screen flex-col bg-background text-foreground">
        <AnalyticsProvider gaId={gaId} gtmId={gtmId} />
        <SiteHeader siteName={settings?.siteName ?? "Viir Trading"} />
        <div className="flex flex-1 flex-col items-center justify-center gap-2 px-4 text-center">
          <h1 className="font-display text-2xl font-bold">This event has been cancelled</h1>
          <p className="text-muted-foreground">Please check back for future sessions.</p>
        </div>
        <SiteFooter settings={settings} />
      </div>
    );
  }

  const { event } = lookup;
  const url = `${getSiteUrl()}/e/${event.slug}`;
  const registrationsOpen =
    event.status === "published" &&
    new Date(event.startsAt).getTime() > Date.now() &&
    (event.seatsRemaining === null || event.seatsRemaining > 0);
  const { gaId, gtmId } = resolveAnalyticsConfig(settings);

  return (
    <div className="theme-signal min-h-screen bg-background text-foreground pb-24 md:pb-0">
      <AnalyticsProvider gaId={gaId} gtmId={gtmId} />
      <ViewEventTracker eventId={event.id} eventTitle={event.title} eventTypeKey={event.eventTypeKey} />
      <EventJsonLd event={event} url={url} />
      <SiteHeader siteName={settings?.siteName ?? "Viir Trading"} />

      <main>
        <section className="mx-auto grid max-w-5xl gap-10 px-4 py-10 sm:px-6 lg:grid-cols-2 lg:items-start lg:gap-16 lg:py-16">
          <EventHero event={event} />
          <div className="lg:sticky lg:top-24">
            <RegistrationFlow event={event} />
          </div>
        </section>

        {event.description && <AboutSection description={event.description} />}
        {event.speakers.length > 0 && <SpeakersSection speakers={event.speakers} />}
        {event.venue && <VenueSection venue={event.venue} />}
      </main>

      <SiteFooter settings={settings} />
      {registrationsOpen && <StickyRegisterBar label="Register Now" />}
    </div>
  );
}
