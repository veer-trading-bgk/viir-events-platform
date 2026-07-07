import { describe, it, expect, vi, beforeEach } from "vitest";
import type { SiteSettingsRepository } from "@/lib/db/repositories";
import type { SiteSettings } from "@/types";
import { ApiError } from "@/lib/errors";

const { ensureDefaultSiteSettings } = vi.hoisted(() => ({ ensureDefaultSiteSettings: vi.fn() }));

vi.mock("@/lib/db/repositories", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/db/repositories")>();
  return { ...actual, ensureDefaultSiteSettings };
});

// Hoisting rationale matches auth.test.ts: `vi.mock` runs before this static import.
import { SettingsService } from "./settings.service";

function makeSettings(overrides: Partial<SiteSettings> = {}): SiteSettings {
  return {
    id: "settings",
    siteName: "Viir Trading",
    defaultMetaPixelId: null,
    defaultGa4Id: null,
    defaultGtmId: null,
    defaultTimezone: "Asia/Kolkata",
    defaultOgImageUrl: null,
    contactEmail: null,
    contactPhone: null,
    socialLinks: {},
    complianceDisclaimer: null,
    featureFlags: {},
    updatedByAdminId: null,
    updatedAt: "2026-07-01T00:00:00.000Z",
    ...overrides,
  };
}

function makeMockSiteSettingsRepository(): SiteSettingsRepository {
  return {
    get: vi.fn(),
    update: vi.fn(),
  };
}

describe("SettingsService", () => {
  let repository: SiteSettingsRepository;
  let service: SettingsService;

  beforeEach(() => {
    repository = makeMockSiteSettingsRepository();
    service = new SettingsService(repository);
    ensureDefaultSiteSettings.mockReset();
  });

  describe("getSettings", () => {
    it("returns the settings row when it exists", async () => {
      const settings = makeSettings({ siteName: "Custom Name" });
      vi.mocked(repository.get).mockResolvedValue(settings);

      await expect(service.getSettings()).resolves.toBe(settings);
    });

    it("throws 404 when settings have never been initialized", async () => {
      vi.mocked(repository.get).mockResolvedValue(null);

      await expect(service.getSettings()).rejects.toMatchObject({ statusCode: 404 });
    });
  });

  describe("getOrInitializeSettings", () => {
    it("returns the existing row without initializing defaults when one already exists", async () => {
      const settings = makeSettings();
      vi.mocked(repository.get).mockResolvedValue(settings);

      const result = await service.getOrInitializeSettings();

      expect(result).toBe(settings);
      expect(ensureDefaultSiteSettings).not.toHaveBeenCalled();
    });

    it("bootstraps default settings when no row exists yet, so the Settings screen's first load never 404s", async () => {
      vi.mocked(repository.get).mockResolvedValue(null);
      const defaults = makeSettings({ siteName: "Viir Trading" });
      ensureDefaultSiteSettings.mockResolvedValue(defaults);

      const result = await service.getOrInitializeSettings();

      expect(result).toBe(defaults);
      expect(ensureDefaultSiteSettings).toHaveBeenCalledTimes(1);
    });
  });

  describe("updateSettings", () => {
    it("delegates the patch and admin id straight to the repository", async () => {
      const updated = makeSettings({ siteName: "Updated Name" });
      vi.mocked(repository.update).mockResolvedValue(updated);

      const result = await service.updateSettings({ siteName: "Updated Name" }, "admin-1");

      expect(repository.update).toHaveBeenCalledWith({ siteName: "Updated Name" }, "admin-1");
      expect(result).toBe(updated);
    });

    it("propagates a repository failure without swallowing it", async () => {
      vi.mocked(repository.update).mockRejectedValue(ApiError.notFound("Site settings have not been initialized yet"));

      await expect(service.updateSettings({ siteName: "X" }, "admin-1")).rejects.toMatchObject({ statusCode: 404 });
    });
  });
});
