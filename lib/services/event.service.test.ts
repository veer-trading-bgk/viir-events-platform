import { describe, it, expect, vi, beforeEach } from "vitest";
import { EventService } from "./event.service";
import { SlugService } from "./slug.service";
import type { EventRepository } from "@/lib/db/repositories";
import type { Event } from "@/types";
import { EVENT_STATUS } from "@/constants/event";
import type { CreateEventInput, UpdateEventInput } from "@/lib/validation";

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
    startsAt: "2026-08-01T06:00:00.000Z",
    endsAt: null,
    timezone: "Asia/Kolkata",
    capacity: null,
    registrationCount: 0,
    status: EVENT_STATUS.DRAFT,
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

function makeMockEventRepository(): EventRepository {
  return {
    getById: vi.fn(),
    getBySlug: vi.fn().mockResolvedValue(null),
    listByStatus: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    cancel: vi.fn(),
    addSpeaker: vi.fn(),
    removeSpeaker: vi.fn(),
    listSpeakers: vi.fn(),
  };
}

describe("EventService", () => {
  let eventRepository: EventRepository;
  let slugService: SlugService;
  let service: EventService;

  beforeEach(() => {
    eventRepository = makeMockEventRepository();
    slugService = new SlugService(eventRepository);
    service = new EventService(eventRepository, slugService);
  });

  describe("createEvent", () => {
    const input: CreateEventInput = {
      title: "Free Webinar",
      eventTypeKey: "webinar",
      startsAt: "2026-08-01T06:00:00.000Z",
      timezone: "Asia/Kolkata",
      isFree: true,
    };

    it("generates a slug and creates the event via the repository", async () => {
      const created = makeEvent();
      vi.mocked(eventRepository.create).mockResolvedValue(created);

      const result = await service.createEvent(input, "admin-1");

      expect(eventRepository.create).toHaveBeenCalledWith(input, "free-webinar", "admin-1");
      expect(result).toBe(created);
    });

    it("appends a numeric suffix when the slug is already taken", async () => {
      vi.mocked(eventRepository.getBySlug).mockResolvedValueOnce(makeEvent({ id: "other-event" }));
      vi.mocked(eventRepository.create).mockResolvedValue(makeEvent({ slug: "free-webinar-2" }));

      await service.createEvent(input, "admin-1");

      expect(eventRepository.create).toHaveBeenCalledWith(input, "free-webinar-2", "admin-1");
    });

    it("attaches every speakerId after creation", async () => {
      const created = makeEvent();
      vi.mocked(eventRepository.create).mockResolvedValue(created);

      await service.createEvent({ ...input, speakerIds: ["speaker-1", "speaker-2"] }, "admin-1");

      expect(eventRepository.addSpeaker).toHaveBeenCalledWith(created.id, "speaker-1");
      expect(eventRepository.addSpeaker).toHaveBeenCalledWith(created.id, "speaker-2");
    });

    it("propagates a repository failure without swallowing it", async () => {
      vi.mocked(eventRepository.create).mockRejectedValue(new Error("write failed"));
      await expect(service.createEvent(input, "admin-1")).rejects.toThrow("write failed");
    });
  });

  describe("updateEvent", () => {
    it("delegates to the repository and returns the updated event", async () => {
      const updated = makeEvent({ title: "Updated title" });
      vi.mocked(eventRepository.update).mockResolvedValue(updated);

      const patch: UpdateEventInput = { title: "Updated title" };
      const result = await service.updateEvent("event-1", patch);

      expect(eventRepository.update).toHaveBeenCalledWith("event-1", patch);
      expect(result.title).toBe("Updated title");
    });
  });

  describe("cancelEvent", () => {
    it("delegates to the repository's cancel method", async () => {
      const cancelled = makeEvent({ status: EVENT_STATUS.CANCELLED });
      vi.mocked(eventRepository.cancel).mockResolvedValue(cancelled);

      const result = await service.cancelEvent("event-1");

      expect(eventRepository.cancel).toHaveBeenCalledWith("event-1");
      expect(result.status).toBe(EVENT_STATUS.CANCELLED);
    });
  });
});
