import { ENTITY_TYPE } from "@/constants/db";
import { Keys } from "@/lib/db/keys";
import type { SiteSettings } from "@/types/site-settings";
import type { FullItemEnvelope } from "./base";

export interface SiteSettingsItem extends FullItemEnvelope, SiteSettings {
  entityType: typeof ENTITY_TYPE.SITE_SETTINGS;
}

export function toSiteSettingsItem(settings: SiteSettings): SiteSettingsItem {
  return {
    ...Keys.siteSettings(),
    entityType: ENTITY_TYPE.SITE_SETTINGS,
    ...settings,
  };
}

export function fromSiteSettingsItem(item: SiteSettingsItem): SiteSettings {
  const { PK: _PK, SK: _SK, entityType: _entityType, ...settings } = item;
  return settings;
}
