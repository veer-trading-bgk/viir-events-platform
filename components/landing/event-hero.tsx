import Image from "next/image";
import { Calendar, Clock, MapPin, Users, Video } from "lucide-react";
import { EventTypeBadge } from "./event-type-badge";
import { formatInTimezone, getTimezoneOffsetLabel } from "@/lib/timezone";
import type { EventDetail } from "@/types";

export function EventHero({ event }: { event: EventDetail }) {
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
      ? event.venue.platform ?? "Online"
      : [event.venue.name, event.venue.city].filter(Boolean).join(", ")
    : null;

  // `seatsRemaining` is only ever non-null when `capacity` is a number too (both derive from the
  // same `computeSeatsRemaining` — see lib/event-detail.ts), so this division is always safe.
  const capacityFilledPct =
    event.seatsRemaining !== null && event.capacity
      ? Math.min(100, Math.round(((event.capacity - event.seatsRemaining) / event.capacity) * 100))
      : null;

  return (
    <div className="flex flex-col gap-8">
      <div className="space-y-5">
        <EventTypeBadge eventTypeKey={event.eventTypeKey} />
        <h1 className="text-balance font-display text-4xl font-bold leading-[1.1] text-foreground sm:text-5xl lg:text-[3.25rem]">
          {event.title}
        </h1>
        {event.shortDescription && (
          <p className="max-w-xl text-lg leading-relaxed text-muted-foreground">{event.shortDescription}</p>
        )}
      </div>

      {/* A stat-card grid, not term/definition pairs — plain divs rather than dl/dt/dd, which
          Lighthouse (correctly) flags when the term/value nesting isn't a flat dl > dt+dd list. */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex items-center gap-3 rounded-xl border border-border bg-secondary px-4 py-3">
          <Calendar className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
          <div>
            <p className="text-xs text-muted-foreground">Date</p>
            <p className="font-medium text-foreground">{dateLabel}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-xl border border-border bg-secondary px-4 py-3">
          <Clock className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
          <div>
            <p className="text-xs text-muted-foreground">Time</p>
            <p className="font-medium text-foreground">
              {timeLabel} <span className="text-muted-foreground">({offsetLabel})</span>
            </p>
          </div>
        </div>
        {venueLabel && (
          <div className="flex items-center gap-3 rounded-xl border border-border bg-secondary px-4 py-3">
            {event.venue?.type === "online" ? (
              <Video className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            ) : (
              <MapPin className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            )}
            <div>
              <p className="text-xs text-muted-foreground">{event.venue?.type === "online" ? "Online via" : "Venue"}</p>
              <p className="font-medium text-foreground">{venueLabel}</p>
            </div>
          </div>
        )}
        {event.speakers.length > 0 && (
          <div className="flex items-center gap-3 rounded-xl border border-border bg-secondary px-4 py-3">
            <Users className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            <div>
              <p className="text-xs text-muted-foreground">Speaker{event.speakers.length > 1 ? "s" : ""}</p>
              <p className="font-medium text-foreground">{event.speakers.map((speaker) => speaker.name).join(", ")}</p>
            </div>
          </div>
        )}
      </div>

      {event.seatsRemaining !== null && (
        <div className="space-y-1.5">
          {capacityFilledPct !== null && (
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
              <div
                className="h-full rounded-full bg-gradient-to-r from-primary to-[hsl(var(--accent-glow))]"
                style={{ width: `${capacityFilledPct}%` }}
              />
            </div>
          )}
          <p className="text-sm font-medium text-primary">
            {event.seatsRemaining > 0
              ? `${event.seatsRemaining} of ${event.capacity} seat${event.seatsRemaining === 1 ? "" : "s"} left`
              : "This event is currently full"}
          </p>
        </div>
      )}

      {event.registrationCount > 0 && (
        <p className="text-sm text-muted-foreground">
          {event.registrationCount.toLocaleString("en-IN")} people have already registered
        </p>
      )}

      {event.heroImageUrl && (
        <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-border">
          <Image
            src={event.heroImageUrl}
            alt={event.title}
            fill
            priority
            sizes="(min-width: 1024px) 640px, 100vw"
            className="object-cover"
          />
        </div>
      )}
    </div>
  );
}
