import type { SpeakerRepository } from "@/lib/db/repositories";
import type { Speaker } from "@/types";
import type { CursorPaginationParams, CursorPaginationResult } from "@/types/common";
import type { CreateSpeakerInput, UpdateSpeakerInput } from "@/lib/validation";
import { logger } from "@/lib/logger";
import { getErrorMessage } from "@/lib/errors";

/**
 * Speaker has no business rules beyond basic CRUD (no slug generation, no capacity checks —
 * unlike Event/Registration) — this service exists mainly to keep the Repository → Service →
 * API layering consistent across every entity, and to log create/update/delete the same way
 * Event does, not because there's complex logic to hide.
 */
export class SpeakerService {
  constructor(private readonly speakerRepository: SpeakerRepository) {}

  async getById(speakerId: string): Promise<Speaker | null> {
    return this.speakerRepository.getById(speakerId);
  }

  async list(params?: CursorPaginationParams): Promise<CursorPaginationResult<Speaker>> {
    return this.speakerRepository.list(params);
  }

  async create(input: CreateSpeakerInput): Promise<Speaker> {
    try {
      const speaker = await this.speakerRepository.create({
        name: input.name,
        bio: input.bio ?? null,
        credentials: input.credentials ?? [],
        photoUrl: input.photoUrl ?? null,
        socialLinks: input.socialLinks ?? {},
      });
      logger.info("speaker_created", { speakerId: speaker.id });
      return speaker;
    } catch (error) {
      logger.error("speaker_creation_failed", { reason: getErrorMessage(error) });
      throw error;
    }
  }

  async update(speakerId: string, input: UpdateSpeakerInput): Promise<Speaker> {
    const speaker = await this.speakerRepository.update(speakerId, input);
    logger.info("speaker_updated", { speakerId });
    return speaker;
  }

  async delete(speakerId: string): Promise<void> {
    await this.speakerRepository.delete(speakerId);
    logger.info("speaker_deleted", { speakerId });
  }
}
