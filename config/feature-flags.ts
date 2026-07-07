import type { FeatureFlags } from "@/types/site-settings";

/**
 * Default feature flags, used until a real `SiteSettings.featureFlags` record exists
 * (Milestone 5 — Admin Dashboard). `isFeatureEnabled` accepts an optional override object so
 * callers can pass live settings data once that milestone lands without this function's shape
 * changing.
 */
const DEFAULT_FEATURE_FLAGS: FeatureFlags = {
  enableWaitlist: false,
};

export function isFeatureEnabled(flag: keyof FeatureFlags, overrides?: FeatureFlags): boolean {
  const flags = { ...DEFAULT_FEATURE_FLAGS, ...overrides };
  return Boolean(flags[flag]);
}
