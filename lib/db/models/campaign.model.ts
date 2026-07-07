import { ENTITY_TYPE } from "@/constants/db";
import { Keys } from "@/lib/db/keys";
import type { Campaign } from "@/types/campaign";
import type { FullItemEnvelope } from "./base";

export interface CampaignItem extends FullItemEnvelope, Campaign {
  entityType: typeof ENTITY_TYPE.CAMPAIGN;
}

export function toCampaignItem(campaign: Campaign): CampaignItem {
  return {
    ...Keys.campaign(campaign.id),
    entityType: ENTITY_TYPE.CAMPAIGN,
    ...campaign,
  };
}

export function fromCampaignItem(item: CampaignItem): Campaign {
  const { PK: _PK, SK: _SK, entityType: _entityType, ...campaign } = item;
  return campaign;
}
