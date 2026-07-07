import { describe, it, expect, vi, beforeEach } from "vitest";
import { AnalyticsService } from "./analytics.service";
import type { CampaignRepository, EventRepository, RegistrationRepository } from "@/lib/db/repositories";
import type { Campaign, EventSummary, Registration } from "@/types";
import { EVENT_STATUS } from "@/constants/event";
import { REGISTRATION_STATUS } from "@/constants/registration";

function makeEventSummary(overrides: Partial<EventSummary> = {}): EventSummary {
  return {
    id: "event-1",
    slug: "free-webinar",
    title: "Free Webinar",
    eventTypeKey: "webinar",
    startsAt: "2026-08-01T06:00:00.000Z",
    timezone: "Asia/Kolkata",
    capacity: null,
    registrationCount: 0,
    status: EVENT_STATUS.PUBLISHED,
    heroImageUrl: null,
    ...overrides,
  };
}

function makeCampaign(overrides: Partial<Campaign> = {}): Campaign {
  return {
    id: "campaign-1",
    name: "July Push",
    platform: "meta",
    externalCampaignId: null,
    startDate: null,
    endDate: null,
    budgetAmount: null,
    status: "active",
    createdAt: "2026-07-01T00:00:00.000Z",
    updatedAt: "2026-07-01T00:00:00.000Z",
    ...overrides,
  };
}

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
    ipAddress: null,
    registeredAt: "2026-07-01T10:00:00.000Z",
    updatedAt: "2026-07-01T10:00:00.000Z",
    utm: null,
    firstTouchUtm: null,
    ...overrides,
  };
}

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

function makeMockCampaignRepository(): CampaignRepository {
  return {
    getById: vi.fn(),
    list: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  };
}

describe("AnalyticsService", () => {
  let eventRepository: EventRepository;
  let registrationRepository: RegistrationRepository;
  let campaignRepository: CampaignRepository;
  let service: AnalyticsService;

  beforeEach(() => {
    eventRepository = makeMockEventRepository();
    registrationRepository = makeMockRegistrationRepository();
    campaignRepository = makeMockCampaignRepository();
    service = new AnalyticsService(eventRepository, registrationRepository, campaignRepository);
  });

  describe("getOverview", () => {
    it("builds registrationsByEvent from every status, sorts topPerformingEvents by count, and counts campaigns via full pagination", async () => {
      const eventA = makeEventSummary({ id: "event-a", title: "Event A", registrationCount: 10 });
      const eventB = makeEventSummary({ id: "event-b", title: "Event B", status: EVENT_STATUS.COMPLETED, registrationCount: 50 });

      vi.mocked(eventRepository.listByStatus).mockImplementation(async (status) => {
        if (status === EVENT_STATUS.PUBLISHED) return { items: [eventA], nextCursor: undefined };
        if (status === EVENT_STATUS.COMPLETED) return { items: [eventB], nextCursor: undefined };
        return { items: [], nextCursor: undefined };
      });

      vi.mocked(campaignRepository.list).mockResolvedValue({
        items: [makeCampaign({ id: "campaign-1", name: "July Push" })],
        nextCursor: undefined,
      });
      // Two pages of registrations for the one campaign, to verify full pagination.
      vi.mocked(registrationRepository.listByCampaign)
        .mockResolvedValueOnce({ items: [makeRegistration(), makeRegistration({ id: "reg-2" })], nextCursor: "cursor-2" })
        .mockResolvedValueOnce({ items: [makeRegistration({ id: "reg-3" })], nextCursor: undefined });

      const overview = await service.getOverview();

      expect(overview.registrationsByEvent).toEqual(
        expect.arrayContaining([
          { eventId: "event-a", eventTitle: "Event A", status: EVENT_STATUS.PUBLISHED, registrationCount: 10 },
          { eventId: "event-b", eventTitle: "Event B", status: EVENT_STATUS.COMPLETED, registrationCount: 50 },
        ])
      );
      expect(overview.topPerformingEvents[0].eventId).toBe("event-b");

      expect(registrationRepository.listByCampaign).toHaveBeenCalledTimes(2);
      expect(overview.registrationsByCampaign).toEqual([
        { campaignId: "campaign-1", campaignName: "July Push", platform: "meta", registrationCount: 3 },
      ]);
    });
  });

  describe("getEventAttributionBreakdown", () => {
    it("aggregates by source, by full utm combination, and by day, paginating the event's registrations to completion", async () => {
      vi.mocked(registrationRepository.listByEvent)
        .mockResolvedValueOnce({
          items: [
            makeRegistration({ id: "reg-1", utm: { campaignId: null, utmSource: "facebook", utmMedium: "cpc", utmCampaign: "jul-2026", utmTerm: null, utmContent: null, fbclid: null, fbp: null, fbc: null, gclid: null, referrerUrl: null, landingPageUrl: null, capturedAt: "2026-07-01T00:00:00.000Z" }, registeredAt: "2026-07-01T09:00:00.000Z" }),
            makeRegistration({ id: "reg-2", utm: { campaignId: null, utmSource: "facebook", utmMedium: "cpc", utmCampaign: "jul-2026", utmTerm: null, utmContent: null, fbclid: null, fbp: null, fbc: null, gclid: null, referrerUrl: null, landingPageUrl: null, capturedAt: "2026-07-01T00:00:00.000Z" }, registeredAt: "2026-07-01T11:00:00.000Z" }),
          ],
          nextCursor: "cursor-2",
        })
        .mockResolvedValueOnce({
          items: [makeRegistration({ id: "reg-3", utm: null, registeredAt: "2026-07-02T09:00:00.000Z" })],
          nextCursor: undefined,
        });

      const breakdown = await service.getEventAttributionBreakdown("event-1");

      expect(registrationRepository.listByEvent).toHaveBeenCalledTimes(2);
      expect(breakdown.totalRegistrations).toBe(3);
      expect(breakdown.bySource).toEqual([
        { source: "facebook", count: 2 },
        { source: "direct", count: 1 },
      ]);
      expect(breakdown.utmBreakdown).toEqual([
        { utmSource: "facebook", utmMedium: "cpc", utmCampaign: "jul-2026", count: 2 },
        { utmSource: "direct", utmMedium: "none", utmCampaign: "none", count: 1 },
      ]);
      expect(breakdown.conversionTrend).toEqual([
        { date: "2026-07-01", count: 2 },
        { date: "2026-07-02", count: 1 },
      ]);
    });

    it("returns empty aggregates for an event with no registrations", async () => {
      vi.mocked(registrationRepository.listByEvent).mockResolvedValue({ items: [], nextCursor: undefined });

      const breakdown = await service.getEventAttributionBreakdown("event-empty");

      expect(breakdown).toEqual({
        eventId: "event-empty",
        totalRegistrations: 0,
        bySource: [],
        utmBreakdown: [],
        conversionTrend: [],
      });
    });
  });
});
