import { cache } from "react";
import { getSettingsService } from "@/lib/services";
import type { PublicSiteSettings, SiteSettings } from "@/types";

/** The public landing page (Milestone 6) needs branding/contact/social/SEO defaults for its
 *  Trust, Contact, and metadata sections. `/api/settings` is `MANAGE_SETTINGS`-gated (super_admin
 *  only), so this whitelists the subset that's safe for anonymous visitors — see
 *  app/api/settings/public/route.ts. */
export function toPublicSiteSettings(settings: SiteSettings): PublicSiteSettings {
  return {
    siteName: settings.siteName,
    contactEmail: settings.contactEmail,
    contactPhone: settings.contactPhone,
    socialLinks: settings.socialLinks,
    complianceDisclaimer: settings.complianceDisclaimer,
    defaultOgImageUrl: settings.defaultOgImageUrl,
    defaultMetaPixelId: settings.defaultMetaPixelId,
    defaultGa4Id: settings.defaultGa4Id,
    defaultGtmId: settings.defaultGtmId,
  };
}

/** Cached per-request (React's `cache()`) so a page's `generateMetadata` and body — which both
 *  need site settings for OG/branding — read the settings row once, not twice. Never throws:
 *  the landing page treats "settings unavailable" the same as "not configured yet" and simply
 *  omits the sections that depend on it, rather than failing the whole page. */
export const getPublicSiteSettings = cache(async (): Promise<PublicSiteSettings | null> => {
  try {
    const settings = await getSettingsService().getOrInitializeSettings();
    return toPublicSiteSettings(settings);
  } catch {
    return null;
  }
});
