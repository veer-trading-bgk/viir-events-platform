"use client";

import { useEffect } from "react";
import { logger } from "@/lib/logger";

/** Catches an error thrown by the root layout itself (rare — `app/error.tsx` handles everything
 *  else). Must render its own `<html>`/`<body>` since it replaces the root layout entirely. */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    logger.error("root_layout_render_error", { message: error.message, digest: error.digest });
  }, [error]);

  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#000", color: "#fff", fontFamily: "system-ui, sans-serif", textAlign: "center", padding: "1rem" }}>
        <div>
          <h1 style={{ fontSize: "1.5rem", fontWeight: 700 }}>Something went wrong</h1>
          <p style={{ color: "#a3a3a3", maxWidth: "28rem" }}>
            The page failed to load. Please refresh, or try again shortly.
          </p>
        </div>
      </body>
    </html>
  );
}
