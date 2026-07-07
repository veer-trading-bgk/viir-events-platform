import type { EventDetail } from "@/types";

/** schema.org `Event` structured data (Milestone 6 SEO requirement). Values come from
 *  admin-entered Event/Venue data, not visitor input, but `<` is still escaped so a title or
 *  description containing `</script>` can't break out of the JSON-LD script tag. */
export function EventJsonLd({ event, url }: { event: EventDetail; url: string }) {
  const attendanceMode = !event.venue
    ? undefined
    : event.venue.type === "online"
      ? "https://schema.org/OnlineEventAttendanceMode"
      : event.venue.type === "hybrid"
        ? "https://schema.org/MixedEventAttendanceMode"
        : "https://schema.org/OfflineEventAttendanceMode";

  const location =
    event.venue?.type === "online"
      ? { "@type": "VirtualLocation", url: event.venue.joinUrl ?? url }
      : event.venue
        ? {
            "@type": "Place",
            name: event.venue.name,
            address: {
              "@type": "PostalAddress",
              streetAddress: event.venue.addressLine ?? undefined,
              addressLocality: event.venue.city ?? undefined,
              addressRegion: event.venue.state ?? undefined,
              addressCountry: event.venue.country ?? undefined,
            },
          }
        : undefined;

  const json = {
    "@context": "https://schema.org",
    "@type": "Event",
    name: event.title,
    description: event.shortDescription ?? event.description ?? undefined,
    startDate: event.startsAt,
    endDate: event.endsAt ?? undefined,
    eventStatus:
      event.status === "cancelled" ? "https://schema.org/EventCancelled" : "https://schema.org/EventScheduled",
    eventAttendanceMode: attendanceMode,
    location,
    image: event.heroImageUrl ?? undefined,
    performer: event.speakers.map((speaker) => ({ "@type": "Person", name: speaker.name })),
    offers: {
      "@type": "Offer",
      price: event.isFree ? 0 : (event.priceAmount ?? undefined),
      priceCurrency: event.isFree ? "INR" : (event.priceCurrency ?? "INR"),
      availability:
        event.seatsRemaining === 0 ? "https://schema.org/SoldOut" : "https://schema.org/InStock",
      url,
    },
    url,
  };

  return (
    <script
      type="application/ld+json"
      // eslint-disable-next-line react/no-danger
      dangerouslySetInnerHTML={{ __html: JSON.stringify(json).replace(/</g, "\\u003c") }}
    />
  );
}
