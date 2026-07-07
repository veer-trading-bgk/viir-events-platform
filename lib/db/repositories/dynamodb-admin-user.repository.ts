import type { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { GetCommand, PutCommand, QueryCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { getDynamoDBClient } from "@/lib/db/client";
import { getTableName } from "@/lib/db/table";
import { Keys } from "@/lib/db/keys";
import { encodeCursor, decodeCursor } from "@/lib/db/cursor";
import {
  toAdminUserItem,
  fromAdminUserItem,
  fromAdminUserItemWithCredentials,
  type AdminUserItem,
  type AdminUserWithCredentials,
} from "@/lib/db/models/admin-user.model";
import { generateId } from "@/lib/id";
import { ApiError } from "@/lib/errors";
import { GSI_NAME } from "@/constants/db";
import { ACCOUNT_LOCKOUT } from "@/constants/auth";
import type { AdminUser } from "@/types";
import type { CursorPaginationParams, CursorPaginationResult } from "@/types/common";
import type { AdminUserRepository } from "./admin-user.repository";

export class DynamoDbAdminUserRepository implements AdminUserRepository {
  private readonly client: DynamoDBDocumentClient;
  private readonly tableName: string;

  constructor(client: DynamoDBDocumentClient = getDynamoDBClient(), tableName: string = getTableName()) {
    this.client = client;
    this.tableName = tableName;
  }

  async getById(adminId: string): Promise<AdminUser | null> {
    const result = await this.client.send(
      new GetCommand({ TableName: this.tableName, Key: Keys.adminUser(adminId) })
    );
    return result.Item ? fromAdminUserItem(result.Item as AdminUserItem) : null;
  }

  async getByEmail(email: string): Promise<AdminUser | null> {
    const item = await this.queryByEmail(email);
    return item ? fromAdminUserItem(item) : null;
  }

  async getByEmailWithCredentials(email: string): Promise<AdminUserWithCredentials | null> {
    const item = await this.queryByEmail(email);
    return item ? fromAdminUserItemWithCredentials(item) : null;
  }

  private async queryByEmail(email: string): Promise<AdminUserItem | null> {
    const gsi1 = Keys.gsi1AdminByEmail(email);
    const result = await this.client.send(
      new QueryCommand({
        TableName: this.tableName,
        IndexName: GSI_NAME.GSI1,
        KeyConditionExpression: "GSI1PK = :pk",
        ExpressionAttributeValues: { ":pk": gsi1.GSI1PK },
        Limit: 1,
      })
    );
    const item = result.Items?.[0];
    return (item as AdminUserItem) ?? null;
  }

  async list(params?: CursorPaginationParams): Promise<CursorPaginationResult<AdminUser>> {
    const directory = Keys.adminsDirectory();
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
      items: ((result.Items ?? []) as AdminUserItem[]).map(fromAdminUserItem),
      nextCursor: encodeCursor(result.LastEvaluatedKey),
    };
  }

  async create(
    adminUser: Omit<AdminUser, "id" | "createdAt" | "updatedAt">,
    passwordHash: string
  ): Promise<AdminUser> {
    const now = new Date().toISOString();
    const full: AdminUser = { ...adminUser, id: generateId(), createdAt: now, updatedAt: now };
    const item = toAdminUserItem(full, passwordHash);
    await this.client.send(
      new PutCommand({ TableName: this.tableName, Item: item, ConditionExpression: "attribute_not_exists(PK)" })
    );
    return full;
  }

  async updateRole(adminId: string, role: AdminUser["role"]): Promise<AdminUser> {
    const result = await this.client.send(
      new UpdateCommand({
        TableName: this.tableName,
        Key: Keys.adminUser(adminId),
        UpdateExpression: "SET #role = :role, updatedAt = :now",
        ConditionExpression: "attribute_exists(PK)",
        ExpressionAttributeNames: { "#role": "role" },
        ExpressionAttributeValues: { ":role": role, ":now": new Date().toISOString() },
        ReturnValues: "ALL_NEW",
      })
    );
    return fromAdminUserItem(result.Attributes as AdminUserItem);
  }

  async setStatus(adminId: string, status: AdminUser["status"]): Promise<AdminUser> {
    const result = await this.client.send(
      new UpdateCommand({
        TableName: this.tableName,
        Key: Keys.adminUser(adminId),
        UpdateExpression: "SET #status = :status, updatedAt = :now",
        ConditionExpression: "attribute_exists(PK)",
        ExpressionAttributeNames: { "#status": "status" },
        ExpressionAttributeValues: { ":status": status, ":now": new Date().toISOString() },
        ReturnValues: "ALL_NEW",
      })
    );
    return fromAdminUserItem(result.Attributes as AdminUserItem);
  }

  async recordLogin(adminId: string, at: string): Promise<void> {
    await this.client.send(
      new UpdateCommand({
        TableName: this.tableName,
        Key: Keys.adminUser(adminId),
        UpdateExpression: "SET lastLoginAt = :at, failedLoginAttempts = :zero, lockedUntil = :null",
        ConditionExpression: "attribute_exists(PK)",
        ExpressionAttributeValues: { ":at": at, ":zero": 0, ":null": null },
      })
    );
  }

  async recordFailedLogin(
    adminId: string
  ): Promise<{ failedLoginAttempts: number; lockedUntil: string | null }> {
    const incremented = await this.client.send(
      new UpdateCommand({
        TableName: this.tableName,
        Key: Keys.adminUser(adminId),
        UpdateExpression: "SET failedLoginAttempts = if_not_exists(failedLoginAttempts, :zero) + :one",
        ConditionExpression: "attribute_exists(PK)",
        ExpressionAttributeValues: { ":zero": 0, ":one": 1 },
        ReturnValues: "UPDATED_NEW",
      })
    );

    const failedLoginAttempts = (incremented.Attributes?.failedLoginAttempts as number) ?? 1;

    if (failedLoginAttempts < ACCOUNT_LOCKOUT.MAX_FAILED_ATTEMPTS) {
      return { failedLoginAttempts, lockedUntil: null };
    }

    const lockedUntil = new Date(Date.now() + ACCOUNT_LOCKOUT.LOCKOUT_MINUTES * 60 * 1000).toISOString();
    await this.client.send(
      new UpdateCommand({
        TableName: this.tableName,
        Key: Keys.adminUser(adminId),
        UpdateExpression: "SET lockedUntil = :lockedUntil",
        ConditionExpression: "attribute_exists(PK)",
        ExpressionAttributeValues: { ":lockedUntil": lockedUntil },
      })
    );

    return { failedLoginAttempts, lockedUntil };
  }

  async changePassword(adminId: string, newPasswordHash: string): Promise<void> {
    const existing = await this.getById(adminId);
    if (!existing) throw ApiError.notFound(`Admin user ${adminId} not found`);
    await this.client.send(
      new UpdateCommand({
        TableName: this.tableName,
        Key: Keys.adminUser(adminId),
        UpdateExpression: "SET passwordHash = :hash, updatedAt = :now",
        ConditionExpression: "attribute_exists(PK)",
        ExpressionAttributeValues: { ":hash": newPasswordHash, ":now": new Date().toISOString() },
      })
    );
  }
}
