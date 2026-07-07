import { ensureDefaultSiteSettings, type SiteSettingsRepository } from "@/lib/db/repositories";
import type { SiteSettings } from "@/types";
import type { UpdateSettingsInput } from "@/lib/validation";
import { ApiError } from "@/lib/errors";

/**
 * Business logic for site-wide settings. Wired to `/api/settings` in Milestone 5 (Admin
 * Dashboard) — the auth/route layer this needed didn't exist before.
 */
export class SettingsService {
  constructor(private readonly siteSettingsRepository: SiteSettingsRepository) {}

  async getSettings(): Promise<SiteSettings> {
    const settings = await this.siteSettingsRepository.get();
    if (!settings) {
      throw ApiError.notFound("Site settings have not been initialized");
    }
    return settings;
  }

  /** Used by the Settings screen's initial load: bootstraps the one-row defaults the first
   *  time anyone visits the page, rather than showing an error before the row has ever been
   *  created by anything. */
  async getOrInitializeSettings(): Promise<SiteSettings> {
    const existing = await this.siteSettingsRepository.get();
    if (existing) return existing;
    return ensureDefaultSiteSettings();
  }

  async updateSettings(patch: UpdateSettingsInput, updatedByAdminId: string): Promise<SiteSettings> {
    return this.siteSettingsRepository.update(patch, updatedByAdminId);
  }
}
