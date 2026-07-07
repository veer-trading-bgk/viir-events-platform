import { z } from "zod";

/**
 * Environment variable validation.
 *
 * Every variable listed in `.env.example` is declared here as `.optional()`, even the ones a
 * later milestone will require at runtime (e.g. `DYNAMODB_TABLE_NAME`, `SESSION_SECRET`).
 * Nothing in this repository consumes them yet, and making them required now would mean this module
 * throws the moment it's imported in any environment that hasn't configured Milestone 2/6
 * infrastructure — including this one. Individual features should assert what *they* need at
 * the point they need it (see `assertServerEnv` below for that pattern), rather than this
 * shared module deciding it for every caller.
 *
 * Server-only secrets and public (`NEXT_PUBLIC_*`) values are kept in separate schemas so a
 * server module can never accidentally import a client-safe subset that's missing a secret it
 * actually needed, and a client module can never accidentally get access to the server schema.
 */

const serverEnvSchema = z.object({
  // Existing V1 integration (Meta Conversions API — lib/analytics/meta-capi-server.ts).
  META_PIXEL_ID: z.string().optional(),
  META_ACCESS_TOKEN: z.string().optional(),
  META_TEST_EVENT_CODE: z.string().optional(),

  // Introduced by Milestone 2 (DynamoDB Data Layer). Table name defaults in lib/db/table.ts
  // if unset; region/endpoint/retry/timeout default in lib/db/client.ts.
  DYNAMODB_TABLE_NAME: z.string().optional(),
  DYNAMODB_ENDPOINT: z.string().optional(), // set only for local DynamoDB Local; omit in production
  DYNAMODB_MAX_RETRIES: z.string().optional(),
  DYNAMODB_TIMEOUT_MS: z.string().optional(),
  AWS_REGION: z.string().optional(),
  // Only needed for local dev against DynamoDB Local, which requires dummy credentials.
  // Production relies on the default IAM credential provider chain — never set these there.
  AWS_ACCESS_KEY_ID: z.string().optional(),
  AWS_SECRET_ACCESS_KEY: z.string().optional(),

  // Introduced by Milestone 1 (Critical Security).
  SESSION_SECRET: z.string().optional(),
  SESSION_COOKIE_NAME: z.string().default("admin_session"),

  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
});

const publicEnvSchema = z.object({
  NEXT_PUBLIC_META_PIXEL_ID: z.string().optional(),
  NEXT_PUBLIC_GA4_MEASUREMENT_ID: z.string().optional(),
  NEXT_PUBLIC_GTM_CONTAINER_ID: z.string().optional(),
  NEXT_PUBLIC_SITE_URL: z.string().url().optional(),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;
export type PublicEnv = z.infer<typeof publicEnvSchema>;

/** Parses `process.env` on demand rather than at module import time — see the note above. */
export function getServerEnv(): ServerEnv {
  return serverEnvSchema.parse(process.env);
}

export function getPublicEnv(): PublicEnv {
  return publicEnvSchema.parse(process.env);
}

/**
 * Fails loudly and immediately if the given keys are not set. Intended for a feature's own
 * entrypoint (e.g. the future database client) to call for the *specific* variables it
 * actually depends on, rather than every consumer of this file paying for every feature's
 * requirements up front.
 */
export function assertServerEnv<K extends keyof ServerEnv>(keys: K[]): void {
  const env = getServerEnv();
  const missing = keys.filter((key) => env[key] === undefined || env[key] === "");
  if (missing.length > 0) {
    throw new Error(`Missing required environment variable(s): ${missing.join(", ")}`);
  }
}
