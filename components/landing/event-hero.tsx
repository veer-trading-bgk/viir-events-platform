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

  return (
    <div className="flex flex-col gap-8">
      <div className="space-y-5">
        <EventTypeBadge eventTypeKey={event.eventTypeKey} />
        <h1 className="text-balance font-display text-4xl font-bold leading-[1.1] text-white sm:text-5xl lg:text-[3.25rem]">
          {event.title}
        </h1>
        {event.shortDescription && (
          <p className="max-w-xl text-lg leading-relaxed text-neutral-300">{event.shortDescription}</p>
        )}
      </div>

      {/* A stat-card grid, not term/definition pairs — plain divs rather than dl/dt/dd, which
          Lighthouse (correctly) flags when the term/value nesting isn't a flat dl > dt+dd list. */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
          <Calendar className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
          <div>
            <p className="text-xs text-neutral-400">Date</p>
            <p className="font-medium text-white">{dateLabel}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
          <Clock className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
          <div>
            <p className="text-xs text-neutral-400">Time</p>
            <p className="font-medium text-white">
              {timeLabel} <span className="text-neutral-400">({offsetLabel})</span>
            </p>
          </div>
        </div>
        {venueLabel && (
          <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
            {event.venue?.type === "online" ? (
              <Video className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            ) : (
              <MapPin className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            )}
            <div>
              <p className="text-xs text-neutral-400">{event.venue?.type === "online" ? "Online via" : "Venue"}</p>
              <p className="font-medium text-white">{venueLabel}</p>
            </div>
          </div>
        )}
        {event.speakers.length > 0 && (
          <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
            <Users className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            <div>
              <p className="text-xs text-neutral-400">Speaker{event.speakers.length > 1 ? "s" : ""}</p>
              <p className="font-medium text-white">{event.speakers.map((speaker) => speaker.name).join(", ")}</p>
            </div>
          </div>
        )}
      </div>

      {event.seatsRemaining !== null && (
        <p className="text-sm font-medium text-primary">
          {event.seatsRemaining > 0
            ? `Only ${event.seatsRemaining} seat${event.seatsRemaining === 1 ? "" : "s"} left`
            : "This event is currently full"}
        </p>
      )}

      {event.registrationCount > 0 && (
        <p className="text-sm text-neutral-400">
          {event.registrationCount.toLocaleString("en-IN")} people have already registered
        </p>
      )}

      {event.heroImageUrl && (
        <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-white/10">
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
