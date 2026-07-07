import { describe, it, expect, vi, beforeEach } from "vitest";
import { RegistrationService } from "./registration.service";
import type { EventRepository, RegistrationRepository, CreateRegistrationResult } from "@/lib/db/repositories";
import type { RateLimiter } from "@/lib/auth/rate-limiter";
import type { Event, Registration } from "@/types";
import { EVENT_STATUS } from "@/constants/event";
import { REGISTRATION_STATUS } from "@/constants/registration";
import type { CreateRegistrationInput } from "@/lib/validation";
import { ApiError } from "@/lib/errors";

function makeEvent(overrides: Partial<Event> = {}): Event {
  return {
    id: "event-1",
    slug: "free-webinar",
    title: "Free Webinar",
    shortDescription: null,
    description: null,
    eventTypeKey: "webinar",
    seriesId: null,
    venueId: null,
    startsAt: "2999-08-01T06:00:00.000Z",
    endsAt: null,
    timezone: "Asia/Kolkata",
    capacity: null,
    registrationCount: 0,
    status: EVENT_STATUS.PUBLISHED,
    isFree: true,
    priceAmount: null,
    priceCurrency: null,
    registrationQuestions: [],
    heroImageUrl: null,
    metaTitle: null,
    metaDescription: null,
    createdByAdminId: "admin-1",
    createdAt: "2026-07-01T00:00:00.000Z",
    updatedAt: "2026-07-01T00:00:00.000Z",
    ...overrides,
  };
}

const validInput: CreateRegistrationInput = {
  eventId: "event-1",
  idempotencyKey: "idem_abcdefghij",
  name: "Priya Sharma",
  email: "priya@example.com",
  phone: "9876543210",
};

function makeMockEventRepository(): EventRepository {
  return {
    getById: vi.fn(),
    getBySlug: vi.fn(),
    listByStatus: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    cancel: vi.fn(),
    addSpeaker: vi.fn(),
    removeSpeaker: vi.fn(),
    listSpeakers: vi.fn(),
  };
}

function makeMockRegistrationRepository(): RegistrationRepository {
  return {
    create: vi.fn(),
    getById: vi.fn(),
    listByEvent: vi.fn(),
    listByPhone: vi.fn(),
    listByEmail: vi.fn(),
    listByCampaign: vi.fn(),
    listByUtmSource: vi.fn(),
    updateStatus: vi.fn(),
  };
}

function makeAllowingRateLimiter(): RateLimiter {
  return vi.fn().mockResolvedValue({ allowed: true, attempts: 1 });
}

describe("RegistrationService", () => {
  let eventRepository: EventRepository;
  let registrationRepository: RegistrationRepository;
  let rateLimiter: RateLimiter;
  let service: RegistrationService;

  beforeEach(() => {
    eventRepository = makeMockEventRepository();
    registrationRepository = makeMockRegistrationRepository();
    // Always-allow by default — every existing test in this file exercises business logic
    // unrelated to rate limiting; the dedicated tests below inject their own limiter mock. The
    // real, DynamoDB-backed limiter (this service's default when none is injected) must never
    // run in a unit test.
    rateLimiter = makeAllowingRateLimiter();
    service = new RegistrationService(eventRepository, registrationRepository, rateLimiter);
  });

  it("throws 404 when the event does not exist", async () => {
    vi.mocked(eventRepository.getById).mockResolvedValue(null);
    await expect(service.register(validInput, { ipAddress: null })).rejects.toMatchObject({
      statusCode: 404,
    });
    expect(registrationRepository.create).not.toHaveBeenCalled();
  });

  describe("rate limiting", () => {
    it("throws 429 and never looks up the event when the IP has exceeded the registration rate limit", async () => {
      const blockingLimiter: RateLimiter = vi.fn().mockResolvedValue({ allowed: false, attempts: 21 });
      const limitedService = new RegistrationService(eventRepository, registrationRepository, blockingLimiter);

      await expect(limitedService.register(validInput, { ipAddress: "1.2.3.4" })).rejects.toMatchObject({
        statusCode: 429,
      });
      expect(blockingLimiter).toHaveBeenCalledWith("register", "1.2.3.4", expect.any(Number), expect.any(Number));
      expect(eventRepository.getById).not.toHaveBeenCalled();
      expect(registrationRepository.create).not.toHaveBeenCalled();
    });

    it("skips the rate-limit check entirely when no IP address is available", async () => {
      vi.mocked(eventRepository.getById).mockResolvedValue(makeEvent());
      const limiter = vi.fn().mockResolvedValue({ allowed: true, attempts: 1 });
      const serviceWithSpy = new RegistrationService(eventRepository, registrationRepository, limiter);

      await serviceWithSpy.register(validInput, { ipAddress: null }).catch(() => {
        // Only asserting the limiter wasn't called — the registration itself may still fail for
        // unrelated reasons (no repository mock configured here) and that's fine for this test.
      });

      expect(limiter).not.toHaveBeenCalled();
    });
  });

  it("throws 410 when the event is not published", async () => {
    vi.mocked(eventRepository.getById).mockResolvedValue(makeEvent({ status: EVENT_STATUS.DRAFT }));
    await expect(service.register(validInput, { ipAddress: null })).rejects.toMatchObject({ statusCode: 410 });
    expect(registrationRepository.create).not.toHaveBeenCalled();
  });

  it("throws 410 when the event's start time has already passed", async () => {
    vi.mocked(eventRepository.getById).mockResolvedValue(
      makeEvent({ startsAt: "2000-01-01T00:00:00.000Z" })
    );
    await expect(service.register(validInput, { ipAddress: null })).rejects.toMatchObject({ statusCode: 410 });
  });

  it("throws 409 when the event is at capacity", async () => {
    vi.mocked(eventRepository.getById).mockResolvedValue(
      makeEvent({ capacity: 10, registrationCount: 10 })
    );
    await expect(service.register(validInput, { ipAddress: null })).rejects.toMatchObject({ statusCode: 409 });
    expect(registrationRepository.create).not.toHaveBeenCalled();
  });

  it("creates a registration and returns a confirmation on the happy path", async () => {
    const event = makeEvent();
    vi.mocked(eventRepository.getById).mockResolvedValue(event);

    const created: CreateRegistrationResult = {
      isNew: true,
      registration: {
        id: "reg-1",
        eventId: event.id,
        name: validInput.name,
        email: validInput.email,
        phone: validInput.phone,
        city: null,
        customFieldResponses: {},
        utmId: null,
        campaignId: null,
        idempotencyKey: validInput.idempotencyKey,
        status: REGISTRATION_STATUS.REGISTERED,
        ipAddress: "1.2.3.4",
        registeredAt: "2026-07-01T10:00:00.000Z",
        updatedAt: "2026-07-01T10:00:00.000Z",
        utm: null,
        firstTouchUtm: null,
      },
    };
    vi.mocked(registrationRepository.create).mockResolvedValue(created);

    const result = await service.register(validInput, { ipAddress: "1.2.3.4" });

    expect(result.isNew).toBe(true);
    expect(result.confirmation.registrationId).toBe("reg-1");
    expect(result.confirmation.event.slug).toBe(event.slug);
    expect(registrationRepository.create).toHaveBeenCalledTimes(1);
    const [passedRegistration] = vi.mocked(registrationRepository.create).mock.calls[0];
    expect(passedRegistration.eventId).toBe(event.id);
    expect(passedRegistration.idempotencyKey).toBe(validInput.idempotencyKey);
  });

  it("embeds both last-touch (utm) and first-touch (firstTouchUtm) attribution and passes both to the repository", async () => {
    const event = makeEvent();
    vi.mocked(eventRepository.getById).mockResolvedValue(event);
    vi.mocked(registrationRepository.create).mockImplementation(async (registration) => ({
      registration,
      isNew: true,
    }));

    await service.register(
      {
        ...validInput,
        utm: { utmSource: "facebook", utmMedium: "cpc", utmCampaign: "jul-2026-launch" },
        firstTouchUtm: { utmSource: "google", utmMedium: "organic" },
      },
      { ipAddress: "1.2.3.4" }
    );

    const [passedRegistration, passedUtm, passedFirstTouchUtm] = vi.mocked(registrationRepository.create).mock
      .calls[0];
    expect(passedUtm?.utmSource).toBe("facebook");
    expect(passedFirstTouchUtm?.utmSource).toBe("google");
    expect(passedRegistration.utm?.utmSource).toBe("facebook");
    expect(passedRegistration.firstTouchUtm?.utmSource).toBe("google");
  });

  it("returns isNew: false and the existing registration on an idempotent replay", async () => {
    const event = makeEvent();
    vi.mocked(eventRepository.getById).mockResolvedValue(event);

    const existing: Registration = {
      id: "reg-existing",
      eventId: event.id,
      name: validInput.name,
      email: validInput.email,
      phone: validInput.phone,
      city: null,
      customFieldResponses: {},
      utmId: null,
      campaignId: null,
      idempotencyKey: validInput.idempotencyKey,
      status: REGISTRATION_STATUS.REGISTERED,
      ipAddress: "1.2.3.4",
      registeredAt: "2026-07-01T09:00:00.000Z",
      updatedAt: "2026-07-01T09:00:00.000Z",
      utm: null,
      firstTouchUtm: null,
    };
    vi.mocked(registrationRepository.create).mockResolvedValue({ isNew: false, registration: existing });

    const result = await service.register(validInput, { ipAddress: "1.2.3.4" });

    expect(result.isNew).toBe(false);
    expect(result.confirmation.registrationId).toBe("reg-existing");
  });

  it("propagates a rejection thrown by the repository (e.g. a race lost at the DB layer)", async () => {
    vi.mocked(eventRepository.getById).mockResolvedValue(makeEvent());
    vi.mocked(registrationRepository.create).mockRejectedValue(ApiError.conflict("This event is full"));

    await expect(service.register(validInput, { ipAddress: null })).rejects.toMatchObject({ statusCode: 409 });
  });
});
