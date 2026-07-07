import type { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { GetCommand, PutCommand, QueryCommand, UpdateCommand, TransactWriteCommand } from "@aws-sdk/lib-dynamodb";
import { TransactionCanceledException } from "@aws-sdk/client-dynamodb";
import { getDynamoDBClient } from "@/lib/db/client";
import { getTableName } from "@/lib/db/table";
import { Keys } from "@/lib/db/keys";
import { encodeCursor, decodeCursor } from "@/lib/db/cursor";
import {
  toRegistrationItems,
  fromRegistrationItem,
  type RegistrationItem,
  type RegistrationIdShadowItem,
  type RegistrationIdempotencyShadowItem,
  type UtmSourceShadowItem,
} from "@/lib/db/models/registration.model";
import type { EmbeddedUtmData } from "@/lib/db/models/utm.model";
import type { EventItem } from "@/lib/db/models/event.model";
import { fromEventItem } from "@/lib/db/models/event.model";
import { logger } from "@/lib/logger";
import { ApiError } from "@/lib/errors";
import { EVENT_STATUS } from "@/constants/event";
import { GSI_NAME } from "@/constants/db";
import type { Registration, RegistrationAttributionSummary } from "@/types";
import type { CursorPaginationParams, CursorPaginationResult } from "@/types/common";
import type { RegistrationRepository, CreateRegistrationResult } from "./registration.repository";

/** Index of each item within the `TransactWriteCommand` built in `create()` — used to read
 *  `TransactionCanceledException.CancellationReasons` at the matching position. */
const TX_INDEX = {
  IDEMPOTENCY: 0,
  EVENT_UPDATE: 1,
  PRIMARY: 2,
  EMAIL_SHADOW: 3,
  ID_SHADOW: 4,
  UTM_SHADOW: 5,
} as const;

export class DynamoDbRegistrationRepository implements RegistrationRepository {
  private readonly client: DynamoDBDocumentClient;
  private readonly tableName: string;

  constructor(client: DynamoDBDocumentClient = getDynamoDBClient(), tableName: string = getTableName()) {
    this.client = client;
    this.tableName = tableName;
  }

  async create(
    registration: Registration,
    utm: EmbeddedUtmData | null,
    firstTouchUtm: EmbeddedUtmData | null = null
  ): Promise<CreateRegistrationResult> {
    const items = toRegistrationItems(registration, utm, firstTouchUtm);
    const eventKey = Keys.event(registration.eventId);

    const transactItems = [
      {
        Put: {
          TableName: this.tableName,
          Item: items.idempotencyShadow,
          ConditionExpression: "attribute_not_exists(PK)",
        },
      },
      {
        Update: {
          TableName: this.tableName,
          Key: eventKey,
          UpdateExpression: "SET registrationCount = registrationCount + :one, updatedAt = :now",
          // `capacity` is a DynamoDB reserved keyword (like `status`) — used bare here, every
          // registration against a capacity-limited event failed with a `ValidationException`
          // ("reserved keyword: capacity"), silently surfaced to visitors as a generic
          // "Registration could not be completed" conflict (see `handleCreateFailure` below,
          // which only recognizes `TransactionCanceledException`). Unlimited-capacity events
          // never hit this branch, which is why it went unnoticed. Discovered while verifying
          // the Milestone 6 registration flow end-to-end against a real DynamoDB instance —
          // existing tests all mock the DynamoDB client, so they never validated expression
          // syntax. Aliasing it below is the fix; the condition's logic is unchanged.
          ConditionExpression:
            "attribute_exists(PK) AND #status = :published AND (attribute_not_exists(#capacity) OR registrationCount < #capacity)",
          ExpressionAttributeNames: { "#status": "status", "#capacity": "capacity" },
          ExpressionAttributeValues: {
            ":one": 1,
            ":now": new Date().toISOString(),
            ":published": EVENT_STATUS.PUBLISHED,
          },
        },
      },
      { Put: { TableName: this.tableName, Item: items.primary } },
      { Put: { TableName: this.tableName, Item: items.emailShadow } },
      { Put: { TableName: this.tableName, Item: items.idShadow } },
      ...(items.utmShadow ? [{ Put: { TableName: this.tableName, Item: items.utmShadow } }] : []),
    ];

    try {
      await this.client.send(new TransactWriteCommand({ TransactItems: transactItems }));
      return { registration, isNew: true };
    } catch (error) {
      return this.handleCreateFailure(error, registration);
    }
  }

  /** Business-level success/failure logging (the milestone's "Registration success"/
   *  "Registration failure" requirement) happens in `RegistrationService`, which is what
   *  actually knows this call succeeded, was an idempotent replay, or was rejected — this
   *  method only translates a DynamoDB transaction outcome into the right typed result/error. */
  private async handleCreateFailure(
    error: unknown,
    attempted: Registration
  ): Promise<CreateRegistrationResult> {
    if (!(error instanceof TransactionCanceledException) || !error.CancellationReasons) {
      throw ApiError.conflict("Registration could not be completed. Please try again.");
    }

    const reasons = error.CancellationReasons;
    const idempotencyFailed = reasons[TX_INDEX.IDEMPOTENCY]?.Code === "ConditionalCheckFailed";
    const eventUpdateFailed = reasons[TX_INDEX.EVENT_UPDATE]?.Code === "ConditionalCheckFailed";

    if (idempotencyFailed) {
      const existing = await this.resolveByIdempotencyKey(attempted.idempotencyKey);
      if (existing) {
        return { registration: existing, isNew: false };
      }
      // Extremely unlikely (the shadow existed a moment ago but is now gone) — treat as a
      // fresh conflict rather than silently succeeding with no data to return.
      throw ApiError.conflict("This registration could not be completed. Please try again.");
    }

    if (eventUpdateFailed) {
      throw await this.explainEventRejection(attempted.eventId);
    }

    throw ApiError.conflict("Registration could not be completed. Please try again.");
  }

  private async explainEventRejection(eventId: string): Promise<ApiError> {
    const event = await this.client.send(new GetCommand({ TableName: this.tableName, Key: Keys.event(eventId) }));
    if (!event.Item) {
      return ApiError.notFound("Event not found");
    }
    const item = event.Item as EventItem;
    if (item.status !== EVENT_STATUS.PUBLISHED) {
      return ApiError.gone("This event is not currently open for registration");
    }
    return ApiError.conflict("This event is full");
  }

  private async resolveByIdempotencyKey(idempotencyKey: string): Promise<Registration | null> {
    const shadowResult = await this.client.send(
      new GetCommand({ TableName: this.tableName, Key: Keys.idempotencyKeyShadow(idempotencyKey) })
    );
    const shadow = shadowResult.Item as RegistrationIdempotencyShadowItem | undefined;
    if (!shadow) return null;

    const primaryResult = await this.client.send(
      new GetCommand({
        TableName: this.tableName,
        Key: Keys.registration(shadow.eventId, shadow.registeredAt, shadow.registrationId),
      })
    );
    if (!primaryResult.Item) return null;
    return fromRegistrationItem(primaryResult.Item as RegistrationItem);
  }

  async getById(registrationId: string): Promise<Registration | null> {
    const shadowResult = await this.client.send(
      new GetCommand({ TableName: this.tableName, Key: Keys.registrationIdShadow(registrationId) })
    );
    const shadow = shadowResult.Item as RegistrationIdShadowItem | undefined;
    if (!shadow) return null;

    const primaryResult = await this.client.send(
      new GetCommand({
        TableName: this.tableName,
        Key: Keys.registration(shadow.eventId, shadow.registeredAt, shadow.registrationId),
      })
    );
    if (!primaryResult.Item) return null;
    return fromRegistrationItem(primaryResult.Item as RegistrationItem);
  }

  async listByEvent(
    eventId: string,
    params?: CursorPaginationParams
  ): Promise<CursorPaginationResult<Registration>> {
    const collection = Keys.registrationsCollection(eventId);
    const result = await this.client.send(
      new QueryCommand({
        TableName: this.tableName,
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :skPrefix)",
        ExpressionAttributeValues: { ":pk": collection.PK, ":skPrefix": collection.skPrefix },
        Limit: params?.limit ?? 20,
        ExclusiveStartKey: decodeCursor(params?.cursor),
      })
    );
    const items = (result.Items ?? []) as RegistrationItem[];
    return {
      items: items.map(fromRegistrationItem),
      nextCursor: encodeCursor(result.LastEvaluatedKey),
    };
  }

  async listByPhone(phone: string): Promise<Registration[]> {
    const gsi3 = Keys.gsi3RegistrationsByPhoneCollection(phone);
    const result = await this.client.send(
      new QueryCommand({
        TableName: this.tableName,
        IndexName: GSI_NAME.GSI3,
        KeyConditionExpression: "GSI3PK = :pk",
        ExpressionAttributeValues: { ":pk": gsi3.GSI3PK },
      })
    );
    return ((result.Items ?? []) as RegistrationItem[]).map(fromRegistrationItem);
  }

  async listByEmail(email: string): Promise<Registration[]> {
    const collection = Keys.registrationsByEmailCollection(email);
    const shadowResult = await this.client.send(
      new QueryCommand({
        TableName: this.tableName,
        KeyConditionExpression: "PK = :pk",
        ExpressionAttributeValues: { ":pk": collection.PK },
      })
    );

    const shadows = (shadowResult.Items ?? []) as { eventId: string; registeredAt: string; registrationId: string }[];
    const registrations = await Promise.all(
      shadows.map(async (shadow) => {
        const primaryResult = await this.client.send(
          new GetCommand({
            TableName: this.tableName,
            Key: Keys.registration(shadow.eventId, shadow.registeredAt, shadow.registrationId),
          })
        );
        return primaryResult.Item ? fromRegistrationItem(primaryResult.Item as RegistrationItem) : null;
      })
    );

    return registrations.filter((registration): registration is Registration => registration !== null);
  }

  async listByCampaign(
    campaignId: string,
    params?: CursorPaginationParams
  ): Promise<CursorPaginationResult<Registration>> {
    const gsi2 = Keys.gsi2RegistrationsByCampaignCollection(campaignId);
    const result = await this.client.send(
      new QueryCommand({
        TableName: this.tableName,
        IndexName: GSI_NAME.GSI2,
        KeyConditionExpression: "GSI2PK = :pk",
        ExpressionAttributeValues: { ":pk": gsi2.GSI2PK },
        Limit: params?.limit ?? 20,
        ExclusiveStartKey: decodeCursor(params?.cursor),
      })
    );
    const items = (result.Items ?? []) as RegistrationItem[];
    return {
      items: items.map(fromRegistrationItem),
      nextCursor: encodeCursor(result.LastEvaluatedKey),
    };
  }

  async listByUtmSource(
    utmSource: string,
    utmCampaign: string,
    params?: CursorPaginationParams
  ): Promise<CursorPaginationResult<RegistrationAttributionSummary>> {
    const collection = Keys.registrationsByUtmSourceCollection(utmSource, utmCampaign);
    const result = await this.client.send(
      new QueryCommand({
        TableName: this.tableName,
        KeyConditionExpression: "PK = :pk",
        ExpressionAttributeValues: { ":pk": collection.PK },
        Limit: params?.limit ?? 20,
        ExclusiveStartKey: decodeCursor(params?.cursor),
      })
    );
    const items = (result.Items ?? []) as UtmSourceShadowItem[];
    return {
      items: items.map((item) => ({
        registrationId: item.registrationId,
        eventId: item.eventId,
        registeredAt: item.registeredAt,
        status: item.status,
        utmSource: item.utmSource,
        utmMedium: item.utmMedium,
        utmCampaign: item.utmCampaign,
      })),
      nextCursor: encodeCursor(result.LastEvaluatedKey),
    };
  }

  async updateStatus(registrationId: string, status: Registration["status"]): Promise<Registration> {
    const shadowResult = await this.client.send(
      new GetCommand({ TableName: this.tableName, Key: Keys.registrationIdShadow(registrationId) })
    );
    const shadow = shadowResult.Item as RegistrationIdShadowItem | undefined;
    if (!shadow) {
      throw ApiError.notFound(`Registration ${registrationId} not found`);
    }

    const primaryKey = Keys.registration(shadow.eventId, shadow.registeredAt, shadow.registrationId);
    const updateResult = await this.client.send(
      new UpdateCommand({
        TableName: this.tableName,
        Key: primaryKey,
        UpdateExpression: "SET #status = :status, updatedAt = :now",
        ConditionExpression: "attribute_exists(PK)",
        ExpressionAttributeNames: { "#status": "status" },
        ExpressionAttributeValues: { ":status": status, ":now": new Date().toISOString() },
        ReturnValues: "ALL_NEW",
      })
    );

    const updated = fromRegistrationItem(updateResult.Attributes as RegistrationItem);

    // Secondary, best-effort sync: the UTM-source shadow (used only for reporting, not
    // correctness-critical) duplicates `status` — see registration.model.ts's documented,
    // bounded fan-out. `syncUtmShadowStatus` itself is a no-op when there's no UTM shadow for
    // this registration. A failure here does not fail the primary status update.
    try {
      await this.syncUtmShadowStatus(updated, status);
    } catch (error) {
      logger.error("utm_shadow_status_sync_failed", {
        registrationId,
        message: error instanceof Error ? error.message : "unknown",
      });
    }

    return updated;
  }

  private async syncUtmShadowStatus(registration: Registration, status: Registration["status"]): Promise<void> {
    const primaryResult = await this.client.send(
      new GetCommand({
        TableName: this.tableName,
        Key: Keys.registration(registration.eventId, registration.registeredAt, registration.id),
      })
    );
    const primary = primaryResult.Item as RegistrationItem | undefined;
    if (!primary?.utm?.utmSource || !primary.utm.utmCampaign) return;

    await this.client.send(
      new UpdateCommand({
        TableName: this.tableName,
        Key: Keys.utmSourceShadow(primary.utm.utmSource, primary.utm.utmCampaign, registration.registeredAt, registration.id),
        UpdateExpression: "SET #status = :status",
        ConditionExpression: "attribute_exists(PK)",
        ExpressionAttributeNames: { "#status": "status" },
        ExpressionAttributeValues: { ":status": status },
      })
    );
  }
}
