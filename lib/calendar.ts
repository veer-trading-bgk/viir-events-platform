/** ICS (RFC 5545) and Google Calendar link generation for the Thank You page's "Add to
 *  Calendar" actions — pure string formatting, no external calendar API/library needed. */

const DEFAULT_DURATION_MS = 60 * 60 * 1000;

export interface CalendarEventInput {
  uid: string;
  title: string;
  description: string;
  location: string;
  url?: string;
  startsAt: string;
  /** Falls back to `startsAt` + 1 hour when the event has no known end time — calendar apps
   *  require a DTEND/end time, but `Event.endsAt` is optional (see types/event.ts). */
  endsAt: string | null;
}

function resolveEndDate(startsAt: string, endsAt: string | null): Date {
  if (endsAt) return new Date(endsAt);
  return new Date(new Date(startsAt).getTime() + DEFAULT_DURATION_MS);
}

function toIcsUtc(date: Date): string {
  return date.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
}

/** Escapes text per RFC 5545 §3.3.11 — backslash first, so it doesn't double-escape the
 *  characters escaped after it. */
function escapeIcsText(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
}

export function buildEventIcs(input: CalendarEventInput): string {
  const start = new Date(input.startsAt);
  const end = resolveEndDate(input.startsAt, input.endsAt);
  const now = toIcsUtc(new Date());

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Viir Trading Events//Registration//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${input.uid}`,
    `DTSTAMP:${now}`,
    `DTSTART:${toIcsUtc(start)}`,
    `DTEND:${toIcsUtc(end)}`,
    `SUMMARY:${escapeIcsText(input.title)}`,
    `DESCRIPTION:${escapeIcsText(input.description)}`,
    `LOCATION:${escapeIcsText(input.location)}`,
  ];
  if (input.url) lines.push(`URL:${input.url}`);
  lines.push("END:VEVENT", "END:VCALENDAR");

  // RFC 5545 §3.1 requires CRLF line endings.
  return lines.join("\r\n");
}

export function buildGoogleCalendarUrl(input: Omit<CalendarEventInput, "uid" | "url">): string {
  const start = new Date(input.startsAt);
  const end = resolveEndDate(input.startsAt, input.endsAt);
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: input.title,
    dates: `${toIcsUtc(start)}/${toIcsUtc(end)}`,
    details: input.description,
    location: input.location,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}
