import { slugify, generateUniqueSlug } from "@/lib/slug";
import { RESERVED_SLUG_SET } from "@/constants/slug";
import type { EventRepository } from "@/lib/db/repositories";

/**
 * Business logic for turning an event title into a stable, unique, safe-to-route-on slug.
 * Wraps the pure `lib/slug.ts` helpers (Milestone 1) with the one thing they deliberately
 * don't know about — what "taken" means for this application (an existing event, or a
 * reserved route word) — which is exactly why this is a service, not a utility.
 */
export class SlugService {
  constructor(private readonly eventRepository: EventRepository) {}

  /** Slugs are generated once at event creation and are immutable afterwards (see
   *  dynamodb-event.repository.ts's `update()`) — this method is only ever called from
   *  `EventService.createEvent`. */
  async generateUniqueSlugForEvent(title: string): Promise<string> {
    return generateUniqueSlug(title, (candidate) => this.isTaken(candidate));
  }

  isValidFormat(slug: string): boolean {
    return slug === slugify(slug) && slug.length > 0;
  }

  private async isTaken(candidate: string): Promise<boolean> {
    if (RESERVED_SLUG_SET.has(candidate)) return true;
    const existing = await this.eventRepository.getBySlug(candidate);
    return existing !== null;
  }
}
