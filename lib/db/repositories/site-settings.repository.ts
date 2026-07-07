import type { SiteSettings } from "@/types";

/** Interface only — no implementation (Milestone 5 — Admin Dashboard). */
export interface SiteSettingsRepository {
  /** GetItem at the fixed `SETTINGS`/`SETTINGS` key — a singleton, no query needed. */
  get(): Promise<SiteSettings | null>;

  update(patch: Partial<Omit<SiteSettings, "id">>, updatedByAdminId: string): Promise<SiteSettings>;
}
