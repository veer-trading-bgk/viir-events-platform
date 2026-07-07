import { getPublicEnv } from "@/config/env";
import type { PublicSiteSettings } from "@/types";

export interface ResolvedAnalyticsConfig {
  gaId?: string;
  gtmId?: string;
}

/**
 * Site Settings (admin-configurable via /admin/settings, no redeploy needed) win when set; env
 * vars are the fallback — the same precedence Milestone 6 already established for
 * `defaultOgImageUrl` (event field wins, settings fill the gap).
 *
 * Meta Pixel deliberately isn't resolved here: it's initialized once, globally, in the root
 * layout (established since before this milestone) from `NEXT_PUBLIC_META_PIXEL_ID` alone —
 * making it settings-driven per-page would risk a page initializing `fbq` against one pixel ID
 * while later calling `fbq('track', ...)` against a different one resolved here, which is worse
 * than just leaving Meta Pixel's existing, working, single source of truth alone.
 */
export function resolveAnalyticsConfig(settings: PublicSiteSettings | null): ResolvedAnalyticsConfig {
  const publicEnv = getPublicEnv();
  return {
    gaId: settings?.defaultGa4Id ?? publicEnv.NEXT_PUBLIC_GA4_MEASUREMENT_ID ?? undefined,
    gtmId: settings?.defaultGtmId ?? publicEnv.NEXT_PUBLIC_GTM_CONTAINER_ID ?? undefined,
  };
}
