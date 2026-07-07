"use client";

import { useEffect, useRef } from "react";
import { track } from "@/lib/analytics/track";
import { ANALYTICS_EVENT } from "@/lib/analytics/events";

interface ViewEventTrackerProps {
  eventId: string;
  eventTitle: string;
  eventTypeKey: string;
}

/** Fires `view_event` (GA4/GTM) + the mapped `ViewContent` (Meta Pixel) exactly once per mount —
 *  a `useRef` guard rather than an empty dependency array alone, since React Strict Mode's
 *  double-invoke in development would otherwise double-fire this. */
export function ViewEventTracker({ eventId, eventTitle, eventTypeKey }: ViewEventTrackerProps) {
  const hasFired = useRef(false);

  useEffect(() => {
    if (hasFired.current) return;
    hasFired.current = true;
    track(ANALYTICS_EVENT.VIEW_EVENT, {
      params: { event_id: eventId, event_title: eventTitle, event_type: eventTypeKey },
    });
  }, [eventId, eventTitle, eventTypeKey]);

  return null;
}
