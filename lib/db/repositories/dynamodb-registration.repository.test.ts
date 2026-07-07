import { describe, it, expect, vi, beforeEach } from "vitest";
import type { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { TransactionCanceledException } from "@aws-sdk/client-dynamodb";
import { DynamoDbRegistrationRepository } from "./dynamodb-registration.repository";
import { Keys } from "@/lib/db/keys";
import { EVENT_STATUS } from "@/constants/event";
import { REGISTRATION_STATUS } from "@/constants/registration";
import type { Registration } from "@/types";

const TABLE_NAME = "TestTable";

function makeRegistration(overrides: Partial<Registration> = {}): Registration {
  return {
    id: "reg-1",
    eventId: "event-1",
    name: "Priya Sharma",
    email: "priya@example.com",
    phone: "9876543210",
    city: null,
    customFieldResponses: {},
    utmId: null,
    campaignId: null,
    idempotencyKey: "idem_abcdefghij",
    status: REGISTRATION_STATUS.REGISTERED,
    ipAddress: "1.2.3.4",
    registeredAt: "2026-07-01T10:00:00.000Z",
    updatedAt: "2026-07-01T10:00:00.000Z",
    utm: null,
    firstTouchUtm: null,
    ...overrides,
  };
}

function makeClient() {
  return { send: vi.fn() } as unknown as DynamoDBDocumentClient & { send: ReturnType<typeof vi.fn> };
}

function makeCancellation(reasons: Array<{ Code: string }>) {
  return new TransactionCanceledException({
    message: "Transaction cancelled",
    CancellationReasons: reasons,
    $metadata: {},
  });
}

describe("DynamoDbRegistrationRepository.create", () => {
  let client: ReturnType<typeof makeClient>;
  let repository: DynamoDbRegistrationRepository;

  beforeEach(() => {
    client = makeClient();
    repository = new DynamoDbRegistrationRepository(client, TABLE_NAME);
  });

  it("writes one atomic TransactWriteItems call with the idempotency put and conditional event update", async () => {
    client.send.mockResolvedValueOnce({});
    const registration = makeRegistration();

    const result = await repository.create(registration, null);

    expect(result).toEqual({ registration, isNew: true });
    expect(client.send).toHaveBeenCalledTimes(1);

    const command = client.send.mock.calls[0][0];
    const items = command.input.TransactItems;
    expect(items).toHaveLength(5); // idempotency, event update, primary, email shadow, id shadow — no UTM shadow

    expect(items[0].Put.ConditionExpression).toBe("attribute_not_exists(PK)");
    expect(items[0].Put.Item).toMatchObject(Keys.idempotencyKeyShadow(registration.idempotencyKey));

    expect(items[1].Update.Key).toEqual(Keys.event(registration.eventId));
    // `capacity` is a DynamoDB reserved keyword — must be aliased via ExpressionAttributeNames,
    // never used bare in a ConditionExpression (a real `ValidationException` on real DynamoDB;
    // see the fix note in dynamodb-registration.repository.ts).
    expect(items[1].Update.ConditionExpression).toContain("registrationCount < #capacity");
    expect(items[1].Update.ConditionExpression).not.toMatch(/[^#]\bcapacity\b/);
    expect(items[1].Update.ExpressionAttributeNames).toMatchObject({ "#capacity": "capacity" });
    expect(items[1].Update.ConditionExpression).toContain("#status = :published");
  });

  it("includes a UTM-source shadow item only when utm.utmSource and utmCampaign are present", async () => {
    client.send.mockResolvedValueOnce({});
    const registration = makeRegistration();

    await repository.create(registration, {
      campaignId: null,
      utmSource: "facebook",
      utmMedium: "cpc",
      utmCampaign: "jul-2026",
      utmTerm: null,
      utmContent: null,
      fbclid: null,
      fbp: null,
      fbc: null,
      gclid: null,
      referrerUrl: null,
      landingPageUrl: null,
      capturedAt: registration.registeredAt,
    });

    const items = client.send.mock.calls[0][0].input.TransactItems;
    expect(items).toHaveLength(6);
    expect(items[5].Put.Item.entityType).toBe("UTM_SOURCE_SHADOW");
  });

  it("embeds firstTouchUtm on the primary item when provided, and defaults it to null when omitted (Milestone 7)", async () => {
    client.send.mockResolvedValueOnce({});
    const registration = makeRegistration();

    await repository.create(registration, null, {
      campaignId: null,
      utmSource: "google",
      utmMedium: "organic",
      utmCampaign: null,
      utmTerm: null,
      utmContent: null,
      fbclid: null,
      fbp: null,
      fbc: null,
      gclid: null,
      referrerUrl: null,
      landingPageUrl: null,
      capturedAt: registration.registeredAt,
    });

    const items = client.send.mock.calls[0][0].input.TransactItems;
    expect(items[2].Put.Item.firstTouchUtm).toMatchObject({ utmSource: "google", utmMedium: "organic" });
  });

  it("defaults firstTouchUtm to null when the caller only passes utm (backward compatible 2-arg call)", async () => {
    client.send.mockResolvedValueOnce({});
    const registration = makeRegistration();

    await repository.create(registration, null);

    const items = client.send.mock.calls[0][0].input.TransactItems;
    expect(items[2].Put.Item.firstTouchUtm).toBeNull();
  });

  it("resolves and returns the existing registration when the idempotency key was already used", async () => {
    const registration = makeRegistration();
    const cancellation = makeCancellation([{ Code: "ConditionalCheckFailed" }, { Code: "None" }]);

    client.send.mockRejectedValueOnce(cancellation); // the TransactWriteCommand itself
    client.send.mockResolvedValueOnce({
      Item: { eventId: registration.eventId, registeredAt: registration.registeredAt, registrationId: registration.id },
    }); // idempotency shadow lookup
    client.send.mockResolvedValueOnce({
      Item: { ...registration, PK: "x", SK: "y", entityType: "REGISTRATION", utm: null },
    }); // primary item lookup

    const result = await repository.create(registration, null);

    expect(result.isNew).toBe(false);
    expect(result.registration.id).toBe(registration.id);
  });

  it("throws a 409 when the event update's condition fails because the event is at capacity", async () => {
    const registration = makeRegistration();
    const cancellation = makeCancellation([{ Code: "None" }, { Code: "ConditionalCheckFailed" }]);

    client.send.mockRejectedValueOnce(cancellation); // the TransactWriteCommand itself
    client.send.mockResolvedValueOnce({
      Item: { status: EVENT_STATUS.PUBLISHED, capacity: 10, registrationCount: 10 },
    }); // explainEventRejection's GetItem on the event

    await expect(repository.create(registration, null)).rejects.toMatchObject({ statusCode: 409 });
  });

  it("throws a 410 when the event update's condition fails because the event is not published", async () => {
    const registration = makeRegistration();
    const cancellation = makeCancellation([{ Code: "None" }, { Code: "ConditionalCheckFailed" }]);

    client.send.mockRejectedValueOnce(cancellation);
    client.send.mockResolvedValueOnce({ Item: { status: EVENT_STATUS.DRAFT } });

    await expect(repository.create(registration, null)).rejects.toMatchObject({ statusCode: 410 });
  });

  it("throws a 404 when the event no longer exists at all", async () => {
    const registration = makeRegistration();
    const cancellation = makeCancellation([{ Code: "None" }, { Code: "ConditionalCheckFailed" }]);

    client.send.mockRejectedValueOnce(cancellation);
    client.send.mockResolvedValueOnce({ Item: undefined });

    await expect(repository.create(registration, null)).rejects.toMatchObject({ statusCode: 404 });
  });
});
