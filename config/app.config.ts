import { PAGINATION_DEFAULTS } from "@/constants/api";

/**
 * Non-secret, non-environment-specific application defaults. Values a `SiteSettings` record
 * (see DATABASE_SCHEMA.md) will override once the settings feature exists (Milestone 5) — this
 * is what the application falls back to before that data exists or when a field is unset.
 */
export const appConfig = {
  siteName: "Viir Trading",
  defaultTimezone: "Asia/Kolkata",
  pagination: {
    defaultPage: PAGINATION_DEFAULTS.PAGE,
    defaultLimit: PAGINATION_DEFAULTS.LIMIT,
    maxLimit: PAGINATION_DEFAULTS.MAX_LIMIT,
  },
} as const;

export type AppConfig = typeof appConfig;
