import type { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { GetCommand, PutCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { ConditionalCheckFailedException } from "@aws-sdk/client-dynamodb";
import { getDynamoDBClient } from "@/lib/db/client";
import { getTableName } from "@/lib/db/table";
import { Keys } from "@/lib/db/keys";
import { encodeCursor, decodeCursor } from "@/lib/db/cursor";
import { toSessionItem, fromSessionItem, type SessionItem } from "@/lib/db/models/session.model";
import { GSI_NAME } from "@/constants/db";
import type { Session } from "@/types";
import type { CursorPaginationParams, CursorPaginationResult } from "@/types/common";
import type { SessionRepository } from "./session.repository";

export class DynamoDbSessionRepository implements SessionRepository {
  private readonly client: DynamoDBDocumentClient;
  private readonly tableName: string;

  constructor(client: DynamoDBDocumentClient = getDynamoDBClient(), tableName: string = getTableName()) {
    this.client = client;
    this.tableName = tableName;
  }

  async create(session: Session): Promise<Session> {
    const item = toSessionItem(session);
    await this.client.send(
      new PutCommand({ TableName: this.tableName, Item: item, ConditionExpression: "attribute_not_exists(PK)" })
    );
    return session;
  }

  async getById(sessionId: string): Promise<Session | null> {
    const result = await this.client.send(
      new GetCommand({ TableName: this.tableName, Key: Keys.session(sessionId) })
    );
    return result.Item ? fromSessionItem(result.Item as SessionItem) : null;
  }

  async listByAdminUser(
    adminUserId: string,
    params?: CursorPaginationParams
  ): Promise<CursorPaginationResult<Session>> {
    const gsi2 = Keys.gsi2SessionsByAdminUserCollection(adminUserId);
    const result = await this.client.send(
      new QueryCommand({
        TableName: this.tableName,
        IndexName: GSI_NAME.GSI2,
        KeyConditionExpression: "GSI2PK = :pk",
        ExpressionAttributeValues: { ":pk": gsi2.GSI2PK },
        Limit: params?.limit ?? 50,
        ExclusiveStartKey: decodeCursor(params?.cursor),
      })
    );
    return {
      items: ((result.Items ?? []) as SessionItem[]).map(fromSessionItem),
      nextCursor: encodeCursor(result.LastEvaluatedKey),
    };
  }

  /** A no-op (not an error) when the session doesn't exist — expired/cleaned-up-by-TTL/never
   *  valid to begin with — so `AuthService.logout()` stays idempotent regardless of what the
   *  client presents. */
  async revoke(sessionId: string): Promise<void> {
    try {
      await this.client.send(
        new UpdateCommand({
          TableName: this.tableName,
          Key: Keys.session(sessionId),
          UpdateExpression: "SET revokedAt = :now",
          ConditionExpression: "attribute_exists(PK)",
          ExpressionAttributeValues: { ":now": new Date().toISOString() },
        })
      );
    } catch (error) {
      if (error instanceof ConditionalCheckFailedException) return;
      throw error;
    }
  }

  async revokeAllForAdminUser(adminUserId: string, exceptSessionId?: string): Promise<number> {
    const { items } = await this.listByAdminUser(adminUserId, { limit: 100 });
    const toRevoke = items.filter((session) => !session.revokedAt && session.id !== exceptSessionId);

    await Promise.all(toRevoke.map((session) => this.revoke(session.id)));
    return toRevoke.length;
  }

  async touch(sessionId: string, lastActivityAt: string): Promise<void> {
    await this.client.send(
      new UpdateCommand({
        TableName: this.tableName,
        Key: Keys.session(sessionId),
        UpdateExpression: "SET lastActivityAt = :now",
        ConditionExpression: "attribute_exists(PK)",
        ExpressionAttributeValues: { ":now": lastActivityAt },
      })
    );
  }
}
