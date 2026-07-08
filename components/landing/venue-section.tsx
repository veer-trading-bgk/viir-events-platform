import { MapPin, Video, ExternalLink } from "lucide-react";
import { TrackedLink } from "@/components/analytics/tracked-link";
import { ANALYTICS_EVENT } from "@/lib/analytics/events";
import type { EventVenueDetails } from "@/types";

export function VenueSection({ venue }: { venue: EventVenueDetails }) {
  const isOnline = venue.type === "online";
  const addressLines = [venue.addressLine, [venue.city, venue.state].filter(Boolean).join(", "), venue.country].filter(
    Boolean
  );

  return (
    <section id="venue" aria-labelledby="venue-heading" className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <h2 id="venue-heading" className="font-display text-2xl font-bold text-foreground sm:text-3xl">
        {isOnline ? "How to join" : "Venue"}
      </h2>
      <div className="mt-6 flex items-start gap-4 rounded-xl border border-border bg-card p-6">
        {isOnline ? (
          <Video className="h-6 w-6 shrink-0 text-primary" aria-hidden="true" />
        ) : (
          <MapPin className="h-6 w-6 shrink-0 text-primary" aria-hidden="true" />
        )}
        <div className="space-y-2">
          <p className="font-medium text-foreground">{venue.name}</p>
          {isOnline ? (
            <p className="text-sm text-muted-foreground">
              The join link will be shared with registered attendees ahead of the event.
            </p>
          ) : (
            addressLines.map((line) => (
              <p key={line} className="text-sm text-muted-foreground">
                {line}
              </p>
            ))
          )}
          {venue.mapUrl && (
            <TrackedLink
              href={venue.mapUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
              eventName={ANALYTICS_EVENT.OUTBOUND_CLICK}
              eventParams={{ destination: "venue_map" }}
            >
              Get directions <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </TrackedLink>
          )}
        </div>
      </div>
    </section>
  );
}
