/**
 * Timezone-aware helpers, built on the native `Intl` API (no extra dependency required).
 *
 * Exists specifically to close a gap identified in the V1 CTO/Architecture Audit: V1's admin
 * date input (`new Date(newDate).toISOString()`) implicitly assumed the admin's browser
 * timezone matched the intended event timezone, silently mis-scheduling events for an admin in
 * a different timezone. Every Event stores an explicit IANA `timezone` (DATABASE_SCHEMA.md);
 * these helpers are how that field gets validated and displayed correctly.
 */

export const DEFAULT_TIMEZONE = "Asia/Kolkata";

export function isValidTimezone(timezone: string): boolean {
  try {
    new Intl.DateTimeFormat(undefined, { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

export function formatInTimezone(
  date: Date | string,
  timezone: string,
  options: Intl.DateTimeFormatOptions = { dateStyle: "full", timeStyle: "short" }
): string {
  const target = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-IN", { ...options, timeZone: timezone }).format(target);
}

/** Returns a short label like "GMT+5:30" for the given timezone at the given instant (offsets
 *  can shift with daylight saving in some timezones, so the instant matters). */
export function getTimezoneOffsetLabel(timezone: string, at: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    timeZoneName: "shortOffset",
  }).formatToParts(at);
  return parts.find((part) => part.type === "timeZoneName")?.value ?? "";
}

function partsToMap(parts: Intl.DateTimeFormatPart[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== "literal") map[part.type] = part.value;
  }
  return map;
}

function getTimezoneOffsetMinutes(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(instant);
  const map = partsToMap(parts);
  const asIfUtc = Date.UTC(
    Number(map.year),
    Number(map.month) - 1,
    Number(map.day),
    Number(map.hour),
    Number(map.minute),
    Number(map.second)
  );
  return (asIfUtc - instant.getTime()) / 60000;
}

/**
 * Added in Milestone 5 (Admin Dashboard) for the Event form: an `<input type="datetime-local">`
 * gives a "wall clock" value with no timezone (e.g. `"2026-07-20T06:00"`) — this combines it
 * with the event's chosen IANA timezone to compute the correct UTC instant, using the standard
 * dependency-free double-formatting technique rather than assuming the admin's own browser
 * timezone (the exact V1 bug this file's module docstring already describes).
 */
export function zonedTimeToUtcIso(localDateTimeValue: string, timeZone: string): string {
  const naiveInstant = new Date(`${localDateTimeValue}:00.000Z`);
  const offsetMinutes = getTimezoneOffsetMinutes(naiveInstant, timeZone);
  return new Date(naiveInstant.getTime() - offsetMinutes * 60000).toISOString();
}

/** The inverse — formats a stored UTC ISO instant back into the `"YYYY-MM-DDTHH:mm"` shape
 *  `<input type="datetime-local">` expects, in the given timezone. */
export function isoToZonedInputValue(isoString: string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(isoString));
  const map = partsToMap(parts);
  return `${map.year}-${map.month}-${map.day}T${map.hour}:${map.minute}`;
}
