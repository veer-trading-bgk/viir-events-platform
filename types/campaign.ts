import type { ID, ISODateString, Timestamps } from "./common";

export type CampaignPlatform = "meta" | "google" | "whatsapp" | "organic" | "referral" | "other";
export type CampaignStatus = "active" | "paused" | "ended";

/** Matches DATABASE_SCHEMA.md `Campaign`. */
export interface Campaign extends Timestamps {
  id: ID;
  name: string;
  platform: CampaignPlatform;
  externalCampaignId: string | null;
  startDate: ISODateString | null;
  endDate: ISODateString | null;
  budgetAmount: number | null;
  status: CampaignStatus;
}
