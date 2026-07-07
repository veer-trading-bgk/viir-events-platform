import type { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { GetCommand, PutCommand, QueryCommand, DeleteCommand } from "@aws-sdk/lib-dynamodb";
import { getDynamoDBClient } from "@/lib/db/client";
import { getTableName } from "@/lib/db/table";
import { Keys } from "@/lib/db/keys";
import { encodeCursor, decodeCursor } from "@/lib/db/cursor";
import { toSpeakerItem, fromSpeakerItem, type SpeakerItem } from "@/lib/db/models/speaker.model";
import { generateId } from "@/lib/id";
import { ApiError } from "@/lib/errors";
import type { Speaker } from "@/types";
import type { CursorPaginationParams, CursorPaginationResult } from "@/types/common";
import type { SpeakerRepository } from "./speaker.repository";

export class DynamoDbSpeakerRepository implements SpeakerRepository {
  private readonly client: DynamoDBDocumentClient;
  private readonly tableName: string;

  constructor(client: DynamoDBDocumentClient = getDynamoDBClient(), tableName: string = getTableName()) {
    this.client = client;
    this.tableName = tableName;
  }

  async getById(speakerId: string): Promise<Speaker | null> {
    const result = await this.client.send(
      new GetCommand({ TableName: this.tableName, Key: Keys.speaker(speakerId) })
    );
    return result.Item ? fromSpeakerItem(result.Item as SpeakerItem) : null;
  }

  async list(params?: CursorPaginationParams): Promise<CursorPaginationResult<Speaker>> {
    const directory = Keys.speakersDirectory();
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
      items: ((result.Items ?? []) as SpeakerItem[]).map(fromSpeakerItem),
      nextCursor: encodeCursor(result.LastEvaluatedKey),
    };
  }

  async create(speaker: Omit<Speaker, "id" | "createdAt" | "updatedAt">): Promise<Speaker> {
    const now = new Date().toISOString();
    const full: Speaker = { ...speaker, id: generateId(), createdAt: now, updatedAt: now };
    const item = toSpeakerItem(full);
    await this.client.send(
      new PutCommand({ TableName: this.tableName, Item: item, ConditionExpression: "attribute_not_exists(PK)" })
    );
    return full;
  }

  async update(speakerId: string, patch: Partial<Speaker>): Promise<Speaker> {
    const existing = await this.getById(speakerId);
    if (!existing) throw ApiError.notFound(`Speaker ${speakerId} not found`);
    const updated: Speaker = { ...existing, ...patch, id: existing.id, updatedAt: new Date().toISOString() };
    const item = toSpeakerItem(updated);
    await this.client.send(
      new PutCommand({ TableName: this.tableName, Item: item, ConditionExpression: "attribute_exists(PK)" })
    );
    return updated;
  }

  async delete(speakerId: string): Promise<void> {
    await this.client.send(new DeleteCommand({ TableName: this.tableName, Key: Keys.speaker(speakerId) }));
  }
}
