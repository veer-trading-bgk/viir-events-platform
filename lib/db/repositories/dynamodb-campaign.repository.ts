import type { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { GetCommand, PutCommand, QueryCommand, DeleteCommand } from "@aws-sdk/lib-dynamodb";
import { getDynamoDBClient } from "@/lib/db/client";
import { getTableName } from "@/lib/db/table";
import { Keys } from "@/lib/db/keys";
import { encodeCursor, decodeCursor } from "@/lib/db/cursor";
import { toCampaignItem, fromCampaignItem, type CampaignItem } from "@/lib/db/models/campaign.model";
import { generateId } from "@/lib/id";
import { ApiError } from "@/lib/errors";
import type { Campaign } from "@/types";
import type { CursorPaginationParams, CursorPaginationResult } from "@/types/common";
import type { CampaignRepository } from "./campaign.repository";

export class DynamoDbCampaignRepository implements CampaignRepository {
  private readonly client: DynamoDBDocumentClient;
  private readonly tableName: string;

  constructor(client: DynamoDBDocumentClient = getDynamoDBClient(), tableName: string = getTableName()) {
    this.client = client;
    this.tableName = tableName;
  }

  async getById(campaignId: string): Promise<Campaign | null> {
    const result = await this.client.send(
      new GetCommand({ TableName: this.tableName, Key: Keys.campaign(campaignId) })
    );
    return result.Item ? fromCampaignItem(result.Item as CampaignItem) : null;
  }

  async list(params?: CursorPaginationParams): Promise<CursorPaginationResult<Campaign>> {
    const directory = Keys.campaignsDirectory();
    const result = await this.client.send(
      new QueryCommand({
        TableName: this.tableName,
        KeyConditionExpression: "PK = :pk",
        ExpressionAttributeValues: { ":pk": directory.PK },
        Limit: params?.limit ?? 50,
        ExclusiveStartKey: decodeCursor(params?.cursor),
      })
    );
    return {
      items: ((result.Items ?? []) as CampaignItem[]).map(fromCampaignItem),
      nextCursor: encodeCursor(result.LastEvaluatedKey),
    };
  }

  async create(campaign: Omit<Campaign, "id" | "createdAt" | "updatedAt">): Promise<Campaign> {
    const now = new Date().toISOString();
    const full: Campaign = { ...campaign, id: generateId(), createdAt: now, updatedAt: now };
    const item = toCampaignItem(full);
    await this.client.send(
      new PutCommand({ TableName: this.tableName, Item: item, ConditionExpression: "attribute_not_exists(PK)" })
    );
    return full;
  }

  async update(campaignId: string, patch: Partial<Campaign>): Promise<Campaign> {
    const existing = await this.getById(campaignId);
    if (!existing) throw ApiError.notFound(`Campaign ${campaignId} not found`);
    const updated: Campaign = { ...existing, ...patch, id: existing.id, updatedAt: new Date().toISOString() };
    const item = toCampaignItem(updated);
    await this.client.send(
      new PutCommand({ TableName: this.tableName, Item: item, ConditionExpression: "attribute_exists(PK)" })
    );
    return updated;
  }

  async delete(campaignId: string): Promise<void> {
    await this.client.send(new DeleteCommand({ TableName: this.tableName, Key: Keys.campaign(campaignId) }));
  }
}
