import type { CampaignRepository, RegistrationRepository } from "@/lib/db/repositories";
import type { Campaign, Registration } from "@/types";
import type { CursorPaginationParams, CursorPaginationResult } from "@/types/common";
import type { CreateCampaignInput, UpdateCampaignInput } from "@/lib/validation";
import { logger } from "@/lib/logger";
import { getErrorMessage, ApiError } from "@/lib/errors";

export interface CampaignAttributionSummary {
  campaignId: string;
  /** Count of registrations in *this page* only — cursor pagination has no cheap global total
   *  (see docs/DYNAMODB_SCHEMA.md's pagination-contract note). Not a lifetime total. */
  registrationsInPage: number;
  registrations: Registration[];
  nextCursor?: string;
}

/**
 * `getAttribution` is the one method here that isn't pure CRUD passthrough — it composes the
 * existing `RegistrationRepository.listByCampaign` (a GSI2 query, see docs/DYNAMODB_SCHEMA.md)
 * to answer "which registrations came from this campaign," which is what "Display attribution
 * data from the existing backend" (Milestone 5) actually means: reusing the access pattern
 * built in Milestone 2/3, not inventing a new analytics pipeline.
 */
export class CampaignService {
  constructor(
    private readonly campaignRepository: CampaignRepository,
    private readonly registrationRepository: RegistrationRepository
  ) {}

  async getById(campaignId: string): Promise<Campaign | null> {
    return this.campaignRepository.getById(campaignId);
  }

  async list(params?: CursorPaginationParams): Promise<CursorPaginationResult<Campaign>> {
    return this.campaignRepository.list(params);
  }

  async create(input: CreateCampaignInput): Promise<Campaign> {
    try {
      const campaign = await this.campaignRepository.create({
        name: input.name,
        platform: input.platform,
        externalCampaignId: input.externalCampaignId ?? null,
        startDate: input.startDate ?? null,
        endDate: input.endDate ?? null,
        budgetAmount: input.budgetAmount ?? null,
        status: input.status ?? "active",
      });
      logger.info("campaign_created", { campaignId: campaign.id });
      return campaign;
    } catch (error) {
      logger.error("campaign_creation_failed", { reason: getErrorMessage(error) });
      throw error;
    }
  }

  async update(campaignId: string, input: UpdateCampaignInput): Promise<Campaign> {
    const campaign = await this.campaignRepository.update(campaignId, input);
    logger.info("campaign_updated", { campaignId });
    return campaign;
  }

  async delete(campaignId: string): Promise<void> {
    await this.campaignRepository.delete(campaignId);
    logger.info("campaign_deleted", { campaignId });
  }

  async getAttribution(
    campaignId: string,
    params?: CursorPaginationParams
  ): Promise<CampaignAttributionSummary> {
    const campaign = await this.campaignRepository.getById(campaignId);
    if (!campaign) {
      throw ApiError.notFound("Campaign not found");
    }
    const page = await this.registrationRepository.listByCampaign(campaignId, params);
    return {
      campaignId,
      registrationsInPage: page.items.length,
      registrations: page.items,
      nextCursor: page.nextCursor,
    };
  }
}
