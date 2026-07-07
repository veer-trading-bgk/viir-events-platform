import { describe, it, expect, vi, beforeEach } from "vitest";
import { VenueService } from "./venue.service";
import type { VenueRepository } from "@/lib/db/repositories";
import type { Venue } from "@/types";
import type { CreateVenueInput, UpdateVenueInput } from "@/lib/validation";

function makeVenue(overrides: Partial<Venue> = {}): Venue {
  return {
    id: "venue-1",
    name: "Zoom Main Room",
    type: "online",
    platform: "Zoom",
    joinUrl: "https://zoom.us/j/123",
    addressLine: null,
    city: null,
    state: null,
    country: null,
    mapUrl: null,
    defaultCapacity: null,
    createdAt: "2026-07-01T00:00:00.000Z",
    updatedAt: "2026-07-01T00:00:00.000Z",
    ...overrides,
  };
}

function makeMockVenueRepository(): VenueRepository {
  return {
    getById: vi.fn(),
    list: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  };
}

describe("VenueService", () => {
  let venueRepository: VenueRepository;
  let service: VenueService;

  beforeEach(() => {
    venueRepository = makeMockVenueRepository();
    service = new VenueService(venueRepository);
  });

  describe("create", () => {
    const input: CreateVenueInput = { name: "Zoom Main Room", type: "online", platform: "Zoom" };

    it("fills in defaults for optional fields and delegates to the repository", async () => {
      const created = makeVenue();
      vi.mocked(venueRepository.create).mockResolvedValue(created);

      const result = await service.create(input);

      expect(venueRepository.create).toHaveBeenCalledWith({
        name: "Zoom Main Room",
        type: "online",
        platform: "Zoom",
        joinUrl: null,
        addressLine: null,
        city: null,
        state: null,
        country: null,
        mapUrl: null,
        defaultCapacity: null,
      });
      expect(result).toBe(created);
    });

    it("propagates a repository failure without swallowing it", async () => {
      vi.mocked(venueRepository.create).mockRejectedValue(new Error("write failed"));
      await expect(service.create(input)).rejects.toThrow("write failed");
    });
  });

  describe("update", () => {
    it("delegates to the repository and returns the updated venue", async () => {
      const updated = makeVenue({ name: "Updated Room" });
      vi.mocked(venueRepository.update).mockResolvedValue(updated);

      const patch: UpdateVenueInput = { name: "Updated Room" };
      const result = await service.update("venue-1", patch);

      expect(venueRepository.update).toHaveBeenCalledWith("venue-1", patch);
      expect(result.name).toBe("Updated Room");
    });
  });

  describe("delete", () => {
    it("delegates to the repository's delete method", async () => {
      await service.delete("venue-1");
      expect(venueRepository.delete).toHaveBeenCalledWith("venue-1");
    });
  });

  describe("list", () => {
    it("delegates to the repository's list method with the given params", async () => {
      const page = { items: [makeVenue()], nextCursor: undefined };
      vi.mocked(venueRepository.list).mockResolvedValue(page);

      const result = await service.list({ limit: 20 });

      expect(venueRepository.list).toHaveBeenCalledWith({ limit: 20 });
      expect(result).toBe(page);
    });
  });
});
