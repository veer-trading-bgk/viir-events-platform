import { getSettingsService } from "@/lib/services";
import { successResponse, handleApiError } from "@/lib/api";
import { toPublicSiteSettings } from "@/lib/public-settings";

/** GET /api/settings/public — no auth. The full `/api/settings` (Milestone 5) is
 *  `MANAGE_SETTINGS`-gated because it also carries feature flags and audit metadata; the public
 *  landing page (Milestone 6) only needs the branding/contact/social/SEO-defaults subset for its
 *  Trust and Contact sections and metadata, which this whitelists via `toPublicSiteSettings`. */
export async function GET() {
  try {
    const settings = await getSettingsService().getOrInitializeSettings();
    return successResponse(toPublicSiteSettings(settings));
  } catch (error) {
    return handleApiError(error);
  }
}
