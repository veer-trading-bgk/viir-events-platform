import type { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { getDynamoDBClient } from "@/lib/db/client";
import { getTableName } from "@/lib/db/table";
import { Keys } from "@/lib/db/keys";
import { toSiteSettingsItem, fromSiteSettingsItem, type SiteSettingsItem } from "@/lib/db/models/site-settings.model";
import { generateId } from "@/lib/id";
import { ApiError } from "@/lib/errors";
import type { SiteSettings } from "@/types";
import type { SiteSettingsRepository } from "./site-settings.repository";

export class DynamoDbSiteSettingsRepository implements SiteSettingsRepository {
  private readonly client: DynamoDBDocumentClient;
  private readonly tableName: string;

  constructor(client: DynamoDBDocumentClient = getDynamoDBClient(), tableName: string = getTableName()) {
    this.client = client;
    this.tableName = tableName;
  }

  async get(): Promise<SiteSettings | null> {
    const result = await this.client.send(
      new GetCommand({ TableName: this.tableName, Key: Keys.siteSettings() })
    );
    return result.Item ? fromSiteSettingsItem(result.Item as SiteSettingsItem) : null;
  }

  async update(patch: Partial<Omit<SiteSettings, "id">>, updatedByAdminId: string): Promise<SiteSettings> {
    const existing = await this.get();
    if (!existing) {
      throw ApiError.notFound(
        "Site settings have not been initialized yet — no default row exists to update."
      );
    }
    const updated: SiteSettings = {
      ...existing,
      ...patch,
      id: existing.id,
      updatedByAdminId,
      updatedAt: new Date().toISOString(),
    };
    const item = toSiteSettingsItem(updated);
    await this.client.send(new PutCommand({ TableName: this.tableName, Item: item }));
    return updated;
  }
}

/** Not part of the `SiteSettingsRepository` interface — a one-time bootstrap helper for
 *  environments where the singleton row doesn't exist yet. Deliberately excluded from the
 *  interface since "initialize defaults" isn't a normal repository read/write operation. */
export async function ensureDefaultSiteSettings(
  client: DynamoDBDocumentClient = getDynamoDBClient(),
  tableName: string = getTableName()
): Promise<SiteSettings> {
  const existing = await client.send(new GetCommand({ TableName: tableName, Key: Keys.siteSettings() }));
  if (existing.Item) {
    return fromSiteSettingsItem(existing.Item as SiteSettingsItem);
  }

  const now = new Date().toISOString();
  const defaults: SiteSettings = {
    id: generateId(),
    siteName: "Viir Trading",
    defaultMetaPixelId: null,
    defaultGa4Id: null,
    defaultGtmId: null,
    defaultTimezone: "Asia/Kolkata",
    defaultOgImageUrl: null,
    contactEmail: null,
    contactPhone: null,
    socialLinks: {},
    complianceDisclaimer: null,
    featureFlags: {},
    updatedByAdminId: null,
    updatedAt: now,
  };
  const item = toSiteSettingsItem(defaults);
  await client.send(
    new PutCommand({ TableName: tableName, Item: item, ConditionExpression: "attribute_not_exists(PK)" })
  );
  return defaults;
}
