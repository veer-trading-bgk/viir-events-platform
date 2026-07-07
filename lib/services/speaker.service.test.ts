import { describe, it, expect, vi, beforeEach } from "vitest";
import { SpeakerService } from "./speaker.service";
import type { SpeakerRepository } from "@/lib/db/repositories";
import type { Speaker } from "@/types";
import type { CreateSpeakerInput, UpdateSpeakerInput } from "@/lib/validation";

function makeSpeaker(overrides: Partial<Speaker> = {}): Speaker {
  return {
    id: "speaker-1",
    name: "Dr. Asha Rao",
    bio: null,
    credentials: [],
    photoUrl: null,
    socialLinks: {},
    createdAt: "2026-07-01T00:00:00.000Z",
    updatedAt: "2026-07-01T00:00:00.000Z",
    ...overrides,
  };
}

function makeMockSpeakerRepository(): SpeakerRepository {
  return {
    getById: vi.fn(),
    list: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  };
}

describe("SpeakerService", () => {
  let speakerRepository: SpeakerRepository;
  let service: SpeakerService;

  beforeEach(() => {
    speakerRepository = makeMockSpeakerRepository();
    service = new SpeakerService(speakerRepository);
  });

  describe("create", () => {
    const input: CreateSpeakerInput = { name: "Dr. Asha Rao" };

    it("fills in defaults for optional fields and delegates to the repository", async () => {
      const created = makeSpeaker();
      vi.mocked(speakerRepository.create).mockResolvedValue(created);

      const result = await service.create(input);

      expect(speakerRepository.create).toHaveBeenCalledWith({
        name: "Dr. Asha Rao",
        bio: null,
        credentials: [],
        photoUrl: null,
        socialLinks: {},
      });
      expect(result).toBe(created);
    });

    it("propagates a repository failure without swallowing it", async () => {
      vi.mocked(speakerRepository.create).mockRejectedValue(new Error("write failed"));
      await expect(service.create(input)).rejects.toThrow("write failed");
    });
  });

  describe("update", () => {
    it("delegates to the repository and returns the updated speaker", async () => {
      const updated = makeSpeaker({ name: "Updated Name" });
      vi.mocked(speakerRepository.update).mockResolvedValue(updated);

      const patch: UpdateSpeakerInput = { name: "Updated Name" };
      const result = await service.update("speaker-1", patch);

      expect(speakerRepository.update).toHaveBeenCalledWith("speaker-1", patch);
      expect(result.name).toBe("Updated Name");
    });
  });

  describe("delete", () => {
    it("delegates to the repository's delete method", async () => {
      await service.delete("speaker-1");
      expect(speakerRepository.delete).toHaveBeenCalledWith("speaker-1");
    });
  });

  describe("list", () => {
    it("delegates to the repository's list method with the given params", async () => {
      const page = { items: [makeSpeaker()], nextCursor: undefined };
      vi.mocked(speakerRepository.list).mockResolvedValue(page);

      const result = await service.list({ limit: 20 });

      expect(speakerRepository.list).toHaveBeenCalledWith({ limit: 20 });
      expect(result).toBe(page);
    });
  });
});
