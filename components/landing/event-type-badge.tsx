import { EVENT_TYPE_LABELS, type EventTypeKey } from "@/constants/event";

/** Renders whatever `eventTypeKey` the event actually has via the shared label lookup — never a
 *  hardcoded "Webinar" string — so a Workshop, Investor Awareness Program, or Offline Event (or
 *  any type added to the lookup later) renders correctly with no landing-page change. */
export function EventTypeBadge({ eventTypeKey, className }: { eventTypeKey: EventTypeKey; className?: string }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-primary ${className ?? ""}`}
    >
      {EVENT_TYPE_LABELS[eventTypeKey]}
    </span>
  );
}
