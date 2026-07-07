import type { ID, ISODateString } from "./common";

export interface SiteSocialLinks {
  facebook?: string;
  instagram?: string;
  linkedin?: string;
  twitter?: string;
}

export interface FeatureFlags {
  enableWaitlist?: boolean;
  [flag: string]: boolean | undefined;
}

/** Matches DATABASE_SCHEMA.md `SiteSettings` (single-row table in V2). */
export interface SiteSettings {
  id: ID;
  siteName: string;
  defaultMetaPixelId: string | null;
  defaultGa4Id: string | null;
  defaultGtmId: string | null;
  defaultTimezone: string;
  defaultOgImageUrl: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  socialLinks: SiteSocialLinks;
  complianceDisclaimer: string | null;
  featureFlags: FeatureFlags;
  updatedByAdminId: ID | null;
  updatedAt: ISODateString;
}

/** Whitelisted subset of `SiteSettings` safe to serve to anonymous visitors — the public
 *  landing page's Trust/Contact/SEO-defaults sections (Milestone 6). Excludes `featureFlags`
 *  (internal) and admin/audit metadata (`updatedByAdminId`, `updatedAt`, `id`). */
export type PublicSiteSettings = Pick<
  SiteSettings,
  | "siteName"
  | "contactEmail"
  | "contactPhone"
  | "socialLinks"
  | "complianceDisclaimer"
  | "defaultOgImageUrl"
  | "defaultMetaPixelId"
  | "defaultGa4Id"
  | "defaultGtmId"
>;
