import type { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { GetCommand, PutCommand, QueryCommand, DeleteCommand } from "@aws-sdk/lib-dynamodb";
import { getDynamoDBClient } from "@/lib/db/client";
import { getTableName } from "@/lib/db/table";
import { Keys } from "@/lib/db/keys";
import { encodeCursor, decodeCursor } from "@/lib/db/cursor";
import { toVenueItem, fromVenueItem, type VenueItem } from "@/lib/db/models/venue.model";
import { generateId } from "@/lib/id";
import { ApiError } from "@/lib/errors";
import type { Venue } from "@/types";
import type { CursorPaginationParams, CursorPaginationResult } from "@/types/common";
import type { VenueRepository } from "./venue.repository";

export class DynamoDbVenueRepository implements VenueRepository {
  private readonly client: DynamoDBDocumentClient;
  private readonly tableName: string;

  constructor(client: DynamoDBDocumentClient = getDynamoDBClient(), tableName: string = getTableName()) {
    this.client = client;
    this.tableName = tableName;
  }

  async getById(venueId: string): Promise<Venue | null> {
    const result = await this.client.send(
      new GetCommand({ TableName: this.tableName, Key: Keys.venue(venueId) })
    );
    return result.Item ? fromVenueItem(result.Item as VenueItem) : null;
  }

  async list(params?: CursorPaginationParams): Promise<CursorPaginationResult<Venue>> {
    const directory = Keys.venuesDirectory();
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
      items: ((result.Items ?? []) as VenueItem[]).map(fromVenueItem),
      nextCursor: encodeCursor(result.LastEvaluatedKey),
    };
  }

  async create(venue: Omit<Venue, "id" | "createdAt" | "updatedAt">): Promise<Venue> {
    const now = new Date().toISOString();
    const full: Venue = { ...venue, id: generateId(), createdAt: now, updatedAt: now };
    const item = toVenueItem(full);
    await this.client.send(
      new PutCommand({ TableName: this.tableName, Item: item, ConditionExpression: "attribute_not_exists(PK)" })
    );
    return full;
  }

  async update(venueId: string, patch: Partial<Venue>): Promise<Venue> {
    const existing = await this.getById(venueId);
    if (!existing) throw ApiError.notFound(`Venue ${venueId} not found`);
    const updated: Venue = { ...existing, ...patch, id: existing.id, updatedAt: new Date().toISOString() };
    const item = toVenueItem(updated);
    await this.client.send(
      new PutCommand({ TableName: this.tableName, Item: item, ConditionExpression: "attribute_exists(PK)" })
    );
    return updated;
  }

  async delete(venueId: string): Promise<void> {
    await this.client.send(new DeleteCommand({ TableName: this.tableName, Key: Keys.venue(venueId) }));
  }
}
