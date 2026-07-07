import { differenceInMinutes, formatDistanceToNow, isFuture, isPast } from "date-fns";

/**
 * Generic date helpers with no knowledge of events, registrations, or any other business
 * entity. Timezone-aware *display* formatting lives in `lib/timezone.ts` — these helpers
 * operate on absolute instants (epoch time), which is timezone-independent by definition.
 */

export function toISOString(date: Date | string): string {
  return (typeof date === "string" ? new Date(date) : date).toISOString();
}

export function isInPast(date: Date | string): boolean {
  return isPast(typeof date === "string" ? new Date(date) : date);
}

export function isInFuture(date: Date | string): boolean {
  return isFuture(typeof date === "string" ? new Date(date) : date);
}

export function minutesUntil(target: Date | string): number {
  const targetDate = typeof target === "string" ? new Date(target) : target;
  return differenceInMinutes(targetDate, new Date());
}

export function relativeTimeFromNow(date: Date | string): string {
  return formatDistanceToNow(typeof date === "string" ? new Date(date) : date, {
    addSuffix: true,
  });
}
