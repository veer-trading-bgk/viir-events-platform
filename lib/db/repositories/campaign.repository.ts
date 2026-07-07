import type { Campaign } from "@/types";
import type { CursorPaginationParams, CursorPaginationResult } from "@/types/common";

/** Interface only — no implementation (Milestone 3+). */
export interface CampaignRepository {
  /** GetItem on the `CAMPAIGNS` directory partition. */
  getById(campaignId: string): Promise<Campaign | null>;

  /** Query on the `CAMPAIGNS` directory partition — bounded reference data, one query. */
  list(params?: CursorPaginationParams): Promise<CursorPaginationResult<Campaign>>;

  create(campaign: Omit<Campaign, "id" | "createdAt" | "updatedAt">): Promise<Campaign>;

  update(campaignId: string, patch: Partial<Campaign>): Promise<Campaign>;

  delete(campaignId: string): Promise<void>;
}
