import { logger } from "@/lib/logger";

/** Logs one structured line per inbound API request. Call at the top of a route handler. */
export function logRequest(request: Request, extra?: Record<string, unknown>): void {
  logger.info("api_request", {
    method: request.method,
    url: request.url,
    ...extra,
  });
}
