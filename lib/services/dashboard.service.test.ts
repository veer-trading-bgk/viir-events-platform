import { describe, it, expect, vi, beforeEach } from "vitest";
import { DashboardService } from "./dashboard.service";
import type { EventRepository, RegistrationRepository } from "@/lib/db/repositories";
import type { EventSummary, Registration } from "@/types";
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

describe("DashboardService", () => {
  let eventRepository: EventRepository;
  let registrationRepository: RegistrationRepository;
  let service: DashboardService;

  beforeEach(() => {
    eventRepository = makeMockEventRepository();
    registrationRepository = makeMockRegistrationRepository();
    service = new DashboardService(eventRepository, registrationRepository);
  });

  it("queries every event status in parallel and sums totals/status counts", async () => {
    const eventA = makeEventSummary({
      id: "event-a",
      status: EVENT_STATUS.PUBLISHED,
      startsAt: "2099-01-01T00:00:00.000Z",
      registrationCount: 5,
    });
    const eventB = makeEventSummary({
      id: "event-b",
      status: EVENT_STATUS.PUBLISHED,
      startsAt: "2020-01-01T00:00:00.000Z",
      registrationCount: 3,
    });
    const eventC = makeEventSummary({ id: "event-c", status: EVENT_STATUS.CANCELLED, registrationCount: 0 });
    const eventD = makeEventSummary({
      id: "event-d",
      status: EVENT_STATUS.COMPLETED,
      startsAt: "2025-01-01T00:00:00.000Z",
      registrationCount: 2,
    });

    vi.mocked(eventRepository.listByStatus).mockImplementation(async (status) => {
      const byStatus: Record<string, EventSummary[]> = {
        [EVENT_STATUS.DRAFT]: [],
        [EVENT_STATUS.PUBLISHED]: [eventA, eventB],
        [EVENT_STATUS.CANCELLED]: [eventC],
        [EVENT_STATUS.COMPLETED]: [eventD],
      };
      return { items: byStatus[status] ?? [], nextCursor: undefined };
    });
    vi.mocked(registrationRepository.listByEvent).mockResolvedValue({ items: [], nextCursor: undefined });

    const summary = await service.getSummary();

    expect(eventRepository.listByStatus).toHaveBeenCalledTimes(4);
    expect(eventRepository.listByStatus).toHaveBeenCalledWith(EVENT_STATUS.DRAFT, { limit: 100 });
    expect(eventRepository.listByStatus).toHaveBeenCalledWith(EVENT_STATUS.PUBLISHED, { limit: 100 });
    expect(eventRepository.listByStatus).toHaveBeenCalledWith(EVENT_STATUS.CANCELLED, { limit: 100 });
    expect(eventRepository.listByStatus).toHaveBeenCalledWith(EVENT_STATUS.COMPLETED, { limit: 100 });

    expect(summary.totalEvents).toBe(4);
    expect(summary.totalRegistrations).toBe(10);
    expect(summary.eventStatusSummary).toEqual({
      [EVENT_STATUS.DRAFT]: 0,
      [EVENT_STATUS.PUBLISHED]: 2,
      [EVENT_STATUS.CANCELLED]: 1,
      [EVENT_STATUS.COMPLETED]: 1,
    });
  });

  it("counts as upcoming only published events whose start time is in the future", async () => {
    const futurePublished = makeEventSummary({
      id: "event-future",
      status: EVENT_STATUS.PUBLISHED,
      startsAt: "2099-01-01T00:00:00.000Z",
    });
    const pastPublished = makeEventSummary({
      id: "event-past",
      status: EVENT_STATUS.PUBLISHED,
      startsAt: "2020-01-01T00:00:00.000Z",
    });
    const futureDraft = makeEventSummary({
      id: "event-draft",
      status: EVENT_STATUS.DRAFT,
      startsAt: "2099-01-01T00:00:00.000Z",
    });

    vi.mocked(eventRepository.listByStatus).mockImplementation(async (status) => {
      const byStatus: Record<string, EventSummary[]> = {
        [EVENT_STATUS.DRAFT]: [futureDraft],
        [EVENT_STATUS.PUBLISHED]: [futurePublished, pastPublished],
        [EVENT_STATUS.CANCELLED]: [],
        [EVENT_STATUS.COMPLETED]: [],
      };
      return { items: byStatus[status] ?? [], nextCursor: undefined };
    });
    vi.mocked(registrationRepository.listByEvent).mockResolvedValue({ items: [], nextCursor: undefined });

    const summary = await service.getSummary();

    expect(summary.upcomingEvents).toBe(1);
  });

  it("builds recentRegistrations from only the 5 most recent published/completed events, capped at 10 total", async () => {
    // 6 published+completed candidates; only the top 5 by startsAt should be queried.
    const candidates = [2030, 2029, 2025, 2024, 2023, 2022].map((year, index) =>
      makeEventSummary({
        id: `event-${index}`,
        title: `Event ${year}`,
        status: index < 2 ? EVENT_STATUS.PUBLISHED : EVENT_STATUS.COMPLETED,
        startsAt: `${year}-01-01T00:00:00.000Z`,
      })
    );

    vi.mocked(eventRepository.listByStatus).mockImplementation(async (status) => {
      if (status === EVENT_STATUS.PUBLISHED) return { items: candidates.slice(0, 2), nextCursor: undefined };
      if (status === EVENT_STATUS.COMPLETED) return { items: candidates.slice(2), nextCursor: undefined };
      return { items: [], nextCursor: undefined };
    });

    vi.mocked(registrationRepository.listByEvent).mockImplementation(async (eventId) => {
      const index = Number(eventId.split("-")[1]);
      // 3 registrations per event, each with a distinct registeredAt so overall order is checkable.
      const items: Registration[] = [0, 1, 2].map((n) =>
        makeRegistration({
          id: `reg-${index}-${n}`,
          eventId,
          registeredAt: `202${6 - index}-0${n + 1}-01T00:00:00.000Z`,
        })
      );
      return { items, nextCursor: undefined };
    });

    const summary = await service.getSummary();

    // The 6th (oldest) candidate event must never be queried.
    expect(registrationRepository.listByEvent).toHaveBeenCalledTimes(5);
    expect(registrationRepository.listByEvent).not.toHaveBeenCalledWith("event-5", expect.anything());
    expect(registrationRepository.listByEvent).toHaveBeenCalledWith("event-0", { limit: 5 });

    expect(summary.recentRegistrations).toHaveLength(10);
    const registeredAts = summary.recentRegistrations.map((r) => r.registeredAt);
    const sorted = [...registeredAts].sort((a, b) => new Date(b).getTime() - new Date(a).getTime());
    expect(registeredAts).toEqual(sorted);
  });
});
