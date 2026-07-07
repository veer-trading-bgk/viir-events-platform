"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { GoogleAnalytics, GoogleTagManager, sendGTMEvent } from "@next/third-parties/google";
import { captureAttributionOnLoad } from "@/lib/analytics/attribution";
import { reportJsError } from "@/lib/analytics/track";

interface AnalyticsProviderProps {
  gaId?: string;
  gtmId?: string;
}

/**
 * Mounted on the public funnel pages (`/e/[slug]`, `/thank-you`) — not the root layout, so
 * marketing/analytics scripts never load on `/admin/*`. Handles the three things every page in
 * the funnel needs regardless of what else is on it:
 *  1. GA4 + GTM script loading (via `@next/third-parties`, the Next.js-recommended approach).
 *  2. Attribution capture (first-touch/last-touch cookies) and a `page_view` dataLayer push on
 *     every route change — covers direct visits, refreshes, and return visits (Milestone 7 §7).
 *  3. Global JS error monitoring (Milestone 7 §9) — anything not already caught by a
 *     component-level try/catch still gets reported.
 */
export function AnalyticsProvider({ gaId, gtmId }: AnalyticsProviderProps) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  useEffect(() => {
    captureAttributionOnLoad();
    sendGTMEvent({ event: "page_view", page_path: pathname });
    // `<GoogleAnalytics>` below already sends GA4's own automatic page_view on this same
    // pathname/searchParams change — see lib/analytics/track.ts's note on why `track()` skips
    // GA4 for PAGE_VIEW specifically.
  }, [pathname, searchParams]);

  useEffect(() => {
    function handleError(event: ErrorEvent) {
      reportJsError(event.message, event.error?.stack);
    }
    function handleRejection(event: PromiseRejectionEvent) {
      const reason = event.reason;
      reportJsError(
        reason instanceof Error ? reason.message : String(reason),
        reason instanceof Error ? reason.stack : undefined
      );
    }

    window.addEventListener("error", handleError);
    window.addEventListener("unhandledrejection", handleRejection);
    return () => {
      window.removeEventListener("error", handleError);
      window.removeEventListener("unhandledrejection", handleRejection);
    };
  }, []);

  return (
    <>
      {gaId && <GoogleAnalytics gaId={gaId} />}
      {gtmId && <GoogleTagManager gtmId={gtmId} />}
    </>
  );
}
