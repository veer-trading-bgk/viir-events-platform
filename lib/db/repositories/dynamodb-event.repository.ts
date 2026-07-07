import type { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { GetCommand, PutCommand, QueryCommand, DeleteCommand } from "@aws-sdk/lib-dynamodb";
import { getDynamoDBClient } from "@/lib/db/client";
import { getTableName } from "@/lib/db/table";
import { Keys } from "@/lib/db/keys";
import { encodeCursor, decodeCursor } from "@/lib/db/cursor";
import {
  toEventItem,
  fromEventItem,
  toEventSpeakerLinkItem,
  type EventItem,
  type EventSpeakerLinkItem,
  type VenueSnapshot,
} from "@/lib/db/models/event.model";
import { fromSpeakerItem, type SpeakerItem } from "@/lib/db/models/speaker.model";
import { fromVenueItem, type VenueItem } from "@/lib/db/models/venue.model";
import { generateId } from "@/lib/id";
import { ApiError } from "@/lib/errors";
import { EVENT_STATUS, type EventStatus } from "@/constants/event";
import { GSI_NAME } from "@/constants/db";
import type { Event, EventSummary, Speaker } from "@/types";
import type { CursorPaginationParams, CursorPaginationResult } from "@/types/common";
import type { CreateEventInput, UpdateEventInput } from "@/lib/validation";
import type { EventRepository } from "./event.repository";

/**
 * Concrete DynamoDB-backed implementation of `EventRepository`. Accepts an optional injected
 * client (defaulting to the shared singleton) so unit tests can supply a mocked
 * `DynamoDBDocumentClient` without touching real AWS — see
 * dynamodb-event.repository.test.ts.
 */
export class DynamoDbEventRepository implements EventRepository {
  private readonly client: DynamoDBDocumentClient;
  private readonly tableName: string;

  constructor(client: DynamoDBDocumentClient = getDynamoDBClient(), tableName: string = getTableName()) {
    this.client = client;
    this.tableName = tableName;
  }

  async getById(eventId: string): Promise<Event | null> {
    const key = Keys.event(eventId);
    const result = await this.client.send(new GetCommand({ TableName: this.tableName, Key: key }));
    if (!result.Item) return null;
    return fromEventItem(result.Item as EventItem);
  }

  async getBySlug(slug: string): Promise<Event | null> {
    const gsi1 = Keys.gsi1EventBySlug(slug);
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
    if (!item) return null;
    return fromEventItem(item as EventItem);
  }

  async listByStatus(
    status: EventStatus,
    params?: CursorPaginationParams
  ): Promise<CursorPaginationResult<EventSummary>> {
    const gsi2 = Keys.gsi2EventsByStatusCollection(status);
    const result = await this.client.send(
      new QueryCommand({
        TableName: this.tableName,
        IndexName: GSI_NAME.GSI2,
        KeyConditionExpression: "GSI2PK = :pk",
        ExpressionAttributeValues: { ":pk": gsi2.GSI2PK },
        Limit: params?.limit ?? 20,
        ExclusiveStartKey: decodeCursor(params?.cursor),
        ScanIndexForward: true,
      })
    );

    const items = (result.Items ?? []) as EventItem[];
    const summaries: EventSummary[] = items.map((item) => {
      const event = fromEventItem(item);
      return {
        id: event.id,
        slug: event.slug,
        title: event.title,
        eventTypeKey: event.eventTypeKey,
        startsAt: event.startsAt,
        timezone: event.timezone,
        capacity: event.capacity,
        registrationCount: event.registrationCount,
        status: event.status,
        heroImageUrl: event.heroImageUrl,
      };
    });

    return { items: summaries, nextCursor: encodeCursor(result.LastEvaluatedKey) };
  }

  async create(input: CreateEventInput, slug: string, createdByAdminId: string): Promise<Event> {
    const now = new Date().toISOString();

    const venueSnapshot = input.venueId ? await this.fetchVenueSnapshot(input.venueId) : null;

    const event: Event = {
      id: generateId(),
      slug,
      title: input.title,
      shortDescription: input.shortDescription ?? null,
      description: input.description ?? null,
      eventTypeKey: input.eventTypeKey,
      seriesId: null,
      venueId: input.venueId ?? null,
      startsAt: input.startsAt,
      endsAt: input.endsAt ?? null,
      timezone: input.timezone,
      capacity: input.capacity ?? null,
      registrationCount: 0,
      status: EVENT_STATUS.DRAFT,
      isFree: input.isFree ?? true,
      priceAmount: input.priceAmount ?? null,
      priceCurrency: input.priceCurrency ?? null,
      registrationQuestions: input.registrationQuestions ?? [],
      heroImageUrl: input.heroImageUrl ?? null,
      metaTitle: input.metaTitle ?? null,
      metaDescription: input.metaDescription ?? null,
      createdByAdminId,
      createdAt: now,
      updatedAt: now,
    };

    const item = toEventItem(event, venueSnapshot);

    await this.client.send(
      new PutCommand({
        TableName: this.tableName,
        Item: item,
        ConditionExpression: "attribute_not_exists(PK)",
      })
    );

    return event;
  }

  async update(eventId: string, input: UpdateEventInput): Promise<Event> {
    const existing = await this.getById(eventId);
    if (!existing) {
      throw ApiError.notFound(`Event ${eventId} not found`);
    }

    // Slugs are immutable after creation (see docs/DYNAMODB_SCHEMA.md §7 "stable URLs") — a
    // title change on `input` never regenerates `existing.slug`.
    const venueSnapshot =
      input.venueId !== undefined
        ? input.venueId
          ? await this.fetchVenueSnapshot(input.venueId)
          : null
        : undefined;

    const updated: Event = {
      ...existing,
      title: input.title ?? existing.title,
      shortDescription: input.shortDescription ?? existing.shortDescription,
      description: input.description ?? existing.description,
      eventTypeKey: input.eventTypeKey ?? existing.eventTypeKey,
      venueId: input.venueId !== undefined ? input.venueId ?? null : existing.venueId,
      startsAt: input.startsAt ?? existing.startsAt,
      endsAt: input.endsAt ?? existing.endsAt,
      timezone: input.timezone ?? existing.timezone,
      capacity: input.capacity !== undefined ? input.capacity ?? null : existing.capacity,
      status: input.status ?? existing.status,
      isFree: input.isFree ?? existing.isFree,
      priceAmount: input.priceAmount ?? existing.priceAmount,
      priceCurrency: input.priceCurrency ?? existing.priceCurrency,
      registrationQuestions: input.registrationQuestions ?? existing.registrationQuestions,
      heroImageUrl: input.heroImageUrl ?? existing.heroImageUrl,
      metaTitle: input.metaTitle ?? existing.metaTitle,
      metaDescription: input.metaDescription ?? existing.metaDescription,
      updatedAt: new Date().toISOString(),
    };

    const resolvedVenueSnapshot =
      venueSnapshot !== undefined ? venueSnapshot : await this.currentVenueSnapshot(eventId);

    const item = toEventItem(updated, resolvedVenueSnapshot);

    await this.client.send(
      new PutCommand({
        TableName: this.tableName,
        Item: item,
        ConditionExpression: "attribute_exists(PK)",
      })
    );

    return updated;
  }

  async cancel(eventId: string): Promise<Event> {
    return this.update(eventId, { status: EVENT_STATUS.CANCELLED });
  }

  async addSpeaker(eventId: string, speakerId: string, role: string | null = null): Promise<void> {
    const speakerResult = await this.client.send(
      new GetCommand({ TableName: this.tableName, Key: Keys.speaker(speakerId) })
    );
    const speakerItem = speakerResult.Item as SpeakerItem | undefined;
    if (!speakerItem) {
      throw ApiError.notFound(`Speaker ${speakerId} not found`);
    }
    const speaker = fromSpeakerItem(speakerItem);

    const linkItem = toEventSpeakerLinkItem(
      eventId,
      speakerId,
      role,
      { name: speaker.name, photoUrl: speaker.photoUrl, credentials: speaker.credentials },
      new Date().toISOString()
    );

    await this.client.send(new PutCommand({ TableName: this.tableName, Item: linkItem }));
  }

  async removeSpeaker(eventId: string, speakerId: string): Promise<void> {
    await this.client.send(
      new DeleteCommand({ TableName: this.tableName, Key: Keys.eventSpeakerLink(eventId, speakerId) })
    );
  }

  async listSpeakers(eventId: string): Promise<Speaker[]> {
    const collection = Keys.eventSpeakerLinksCollection(eventId);
    const result = await this.client.send(
      new QueryCommand({
        TableName: this.tableName,
        KeyConditionExpression: "PK = :pk AND begins_with(SK, :skPrefix)",
        ExpressionAttributeValues: { ":pk": collection.PK, ":skPrefix": collection.skPrefix },
      })
    );

    const links = (result.Items ?? []) as EventSpeakerLinkItem[];
    return links.map((link) => ({
      id: link.speakerId,
      name: link.speakerSnapshot.name,
      bio: null,
      credentials: link.speakerSnapshot.credentials,
      photoUrl: link.speakerSnapshot.photoUrl,
      socialLinks: {},
      createdAt: link.createdAt,
      updatedAt: link.createdAt,
    }));
  }

  private async fetchVenueSnapshot(venueId: string): Promise<VenueSnapshot | null> {
    const result = await this.client.send(
      new GetCommand({ TableName: this.tableName, Key: Keys.venue(venueId) })
    );
    if (!result.Item) {
      throw ApiError.notFound(`Venue ${venueId} not found`);
    }
    const venue = fromVenueItem(result.Item as VenueItem);
    return {
      name: venue.name,
      type: venue.type,
      platform: venue.platform,
      joinUrl: venue.joinUrl,
      addressLine: venue.addressLine,
      city: venue.city,
      state: venue.state,
      country: venue.country,
      mapUrl: venue.mapUrl,
    };
  }

  private async currentVenueSnapshot(eventId: string): Promise<VenueSnapshot | null> {
    const result = await this.client.send(
      new GetCommand({ TableName: this.tableName, Key: Keys.event(eventId) })
    );
    return (result.Item as EventItem | undefined)?.venueSnapshot ?? null;
  }
}
