"use client";

import { useEffect } from "react";
import Link from "next/link";
import { logger } from "@/lib/logger";

/** Next.js App Router error boundary for the public site (`/`, `/e/[slug]`, `/thank-you`) —
 *  catches a rendering error anywhere in that tree and shows a branded, recoverable screen
 *  instead of the framework's generic default. Final Milestone hardening: no error boundary
 *  existed anywhere in the app before this. */
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    logger.error("client_render_error", { message: error.message, digest: error.digest });
  }, [error]);

  return (
    <div className="theme-signal flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-4 text-center text-foreground">
      <h1 className="font-display text-2xl font-bold">Something went wrong</h1>
      <p className="max-w-md text-muted-foreground">
        We hit an unexpected error loading this page. Please try again — if the problem
        continues, come back a little later.
      </p>
      <div className="flex gap-3">
        <button
          type="button"
          onClick={reset}
          className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground"
        >
          Try again
        </button>
        <Link href="/" className="rounded-full border border-border px-5 py-2.5 text-sm font-semibold text-foreground">
          Back to home
        </Link>
      </div>
    </div>
  );
}
