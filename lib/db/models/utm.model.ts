import type { UtmInput, UtmAttribution } from "@/types/utm";

/**
 * UTM has no independent access pattern of its own beyond "attached to the one registration
 * that captured it" and "grouped by source/campaign for reporting" (both served off the
 * Registration item and its `utmSourceShadow` — see registration.model.ts). A true 1:1
 * relationship with no query pattern of its own is exactly the case DynamoDB single-table
 * guidance says to embed rather than split into a second item, so — unlike Speaker/Venue,
 * which get their own items — UTM is mapped onto an embedded object on the Registration item,
 * not a standalone item type.
 *
 * `types/utm.ts`'s `Utm.id` and `Utm.registrationId` are dropped here because both are
 * implicit once the object is embedded on its one owning Registration item.
 */
export type EmbeddedUtmData = UtmAttribution;

export function toEmbeddedUtm(input: UtmInput | undefined, capturedAt: string): EmbeddedUtmData | null {
  if (!input) return null;
  return {
    campaignId: null,
    utmSource: input.utmSource ?? null,
    utmMedium: input.utmMedium ?? null,
    utmCampaign: input.utmCampaign ?? null,
    utmTerm: input.utmTerm ?? null,
    utmContent: input.utmContent ?? null,
    fbclid: input.fbclid ?? null,
    fbp: input.fbp ?? null,
    fbc: input.fbc ?? null,
    gclid: input.gclid ?? null,
    referrerUrl: input.referrerUrl ?? null,
    landingPageUrl: input.landingPageUrl ?? null,
    capturedAt,
  };
}
