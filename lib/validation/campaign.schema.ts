import { z } from "zod";

const campaignPlatformTuple = ["meta", "google", "whatsapp", "organic", "referral", "other"] as const;
const campaignStatusTuple = ["active", "paused", "ended"] as const;

export const createCampaignSchema = z.object({
  name: z.string().min(2).max(150),
  platform: z.enum(campaignPlatformTuple),
  externalCampaignId: z.string().max(200).optional(),
  startDate: z.string().date().optional(),
  endDate: z.string().date().optional(),
  budgetAmount: z.number().nonnegative().optional(),
  status: z.enum(campaignStatusTuple).default("active"),
});

export const updateCampaignSchema = createCampaignSchema.partial();

export type CreateCampaignInput = z.infer<typeof createCampaignSchema>;
export type UpdateCampaignInput = z.infer<typeof updateCampaignSchema>;
