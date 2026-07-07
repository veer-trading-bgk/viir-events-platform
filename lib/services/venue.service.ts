import type { VenueRepository } from "@/lib/db/repositories";
import type { Venue } from "@/types";
import type { CursorPaginationParams, CursorPaginationResult } from "@/types/common";
import type { CreateVenueInput, UpdateVenueInput } from "@/lib/validation";
import { logger } from "@/lib/logger";
import { getErrorMessage } from "@/lib/errors";

export class VenueService {
  constructor(private readonly venueRepository: VenueRepository) {}

  async getById(venueId: string): Promise<Venue | null> {
    return this.venueRepository.getById(venueId);
  }

  async list(params?: CursorPaginationParams): Promise<CursorPaginationResult<Venue>> {
    return this.venueRepository.list(params);
  }

  async create(input: CreateVenueInput): Promise<Venue> {
    try {
      const venue = await this.venueRepository.create({
        name: input.name,
        type: input.type,
        platform: input.platform ?? null,
        joinUrl: input.joinUrl ?? null,
        addressLine: input.addressLine ?? null,
        city: input.city ?? null,
        state: input.state ?? null,
        country: input.country ?? null,
        mapUrl: input.mapUrl ?? null,
        defaultCapacity: input.defaultCapacity ?? null,
      });
      logger.info("venue_created", { venueId: venue.id });
      return venue;
    } catch (error) {
      logger.error("venue_creation_failed", { reason: getErrorMessage(error) });
      throw error;
    }
  }

  async update(venueId: string, input: UpdateVenueInput): Promise<Venue> {
    const venue = await this.venueRepository.update(venueId, input);
    logger.info("venue_updated", { venueId });
    return venue;
  }

  async delete(venueId: string): Promise<void> {
    await this.venueRepository.delete(venueId);
    logger.info("venue_deleted", { venueId });
  }
}
