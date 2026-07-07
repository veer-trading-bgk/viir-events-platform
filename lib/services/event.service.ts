import type { EventRepository } from "@/lib/db/repositories";
import type { SlugService } from "./slug.service";
import type { Event, EventSummary } from "@/types";
import type { CursorPaginationParams, CursorPaginationResult } from "@/types/common";
import type { EventStatus } from "@/constants/event";
import type { CreateEventInput, UpdateEventInput } from "@/lib/validation";
import { logger } from "@/lib/logger";
import { getErrorMessage } from "@/lib/errors";

/**
 * Business logic for event management/retrieval: validates input shape is already guaranteed
 * by the zod schema the API route parsed with (see docs/API_SPEC.md's "client validation is a
 * UX convenience, never the security boundary" — the route is the boundary; this service
 * trusts its typed input), resolves the slug, orchestrates speaker attachment, logs every
 * create/update/cancel, and returns typed results. No DynamoDB-specific code lives here.
 */
export class EventService {
  constructor(
    private readonly eventRepository: EventRepository,
    private readonly slugService: SlugService
  ) {}

  async getEventById(eventId: string): Promise<Event | null> {
    return this.eventRepository.getById(eventId);
  }

  async getEventBySlug(slug: string): Promise<Event | null> {
    return this.eventRepository.getBySlug(slug);
  }

  async listEvents(
    status: EventStatus,
    params?: CursorPaginationParams
  ): Promise<CursorPaginationResult<EventSummary>> {
    return this.eventRepository.listByStatus(status, params);
  }

  async createEvent(input: CreateEventInput, createdByAdminId: string): Promise<Event> {
    try {
      const slug = await this.slugService.generateUniqueSlugForEvent(input.title);
      const event = await this.eventRepository.create(input, slug, createdByAdminId);

      if (input.speakerIds?.length) {
        await Promise.all(input.speakerIds.map((speakerId) => this.eventRepository.addSpeaker(event.id, speakerId)));
      }

      logger.info("event_created", {
        eventId: event.id,
        slug: event.slug,
        eventTypeKey: event.eventTypeKey,
        createdByAdminId,
      });

      return event;
    } catch (error) {
      logger.error("event_creation_failed", { title: input.title, reason: getErrorMessage(error) });
      throw error;
    }
  }

  async updateEvent(eventId: string, input: UpdateEventInput): Promise<Event> {
    try {
      const updated = await this.eventRepository.update(eventId, input);
      logger.info("event_updated", { eventId, changedFields: Object.keys(input) });
      return updated;
    } catch (error) {
      logger.error("event_update_failed", { eventId, reason: getErrorMessage(error) });
      throw error;
    }
  }

  async cancelEvent(eventId: string): Promise<Event> {
    try {
      const cancelled = await this.eventRepository.cancel(eventId);
      logger.info("event_deleted", { eventId });
      return cancelled;
    } catch (error) {
      logger.error("event_deletion_failed", { eventId, reason: getErrorMessage(error) });
      throw error;
    }
  }
}
