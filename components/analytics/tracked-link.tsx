"use client";

import { forwardRef, type AnchorHTMLAttributes } from "react";
import { track } from "@/lib/analytics/track";
import type { AnalyticsEventName } from "@/lib/analytics/events";

interface TrackedLinkProps extends AnchorHTMLAttributes<HTMLAnchorElement> {
  eventName: AnalyticsEventName;
  eventParams?: Record<string, unknown>;
}

/** The one sanctioned way a link fires an analytics event on click — server components (most of
 *  `components/landing/*`) render this client component for any link that needs to be tracked
 *  (calendar downloads, outbound social/venue links) rather than reaching for `track()`
 *  themselves or attaching a raw `onClick` that calls `gtag`/`fbq` directly.
 *
 *  `forwardRef` so this works as the child of `<Button asChild>` (Radix `Slot` clones its child
 *  and forwards a ref onto it). */
export const TrackedLink = forwardRef<HTMLAnchorElement, TrackedLinkProps>(function TrackedLink(
  { eventName, eventParams, onClick, ...anchorProps },
  ref
) {
  return (
    <a
      {...anchorProps}
      ref={ref}
      onClick={(event) => {
        track(eventName, { params: eventParams });
        onClick?.(event);
      }}
    />
  );
});
