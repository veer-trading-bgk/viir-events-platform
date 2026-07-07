import type { Event, EventSummary, Speaker } from "@/types";
import type { CursorPaginationParams, CursorPaginationResult } from "@/types/common";
import type { EventStatus } from "@/constants/event";
import type { CreateEventInput, UpdateEventInput } from "@/lib/validation";

/**
 * Interface only — no implementation. A concrete DynamoDB-backed implementation is Milestone 3
 * (Event Engine) work; this defines the contract it must fulfil. Every method here is
 * satisfiable via the PK/SK/GSI1/GSI2 design in docs/DYNAMODB_SCHEMA.md with zero table scans.
 */
export interface EventRepository {
  /** GetItem on the event's own partition (`EVENT#<id>` / `METADATA`). */
  getById(eventId: string): Promise<Event | null>;

  /** GSI1 query (`EVENTSLUG#<slug>`) — powers the public event landing page. */
  getBySlug(slug: string): Promise<Event | null>;

  /** GSI2 query (`EVENTSTATUS#<status>`), sorted by `startsAt`. Powers both the public
   *  "upcoming events" listing (status = published) and each admin status tab. */
  listByStatus(
    status: EventStatus,
    params?: CursorPaginationParams
  ): Promise<CursorPaginationResult<EventSummary>>;

  /**
   * `slug`/`createdByAdminId` were added as explicit parameters in Milestone 3 — the interface
   * as originally written in Milestone 2 had no way to receive either, and both are mandatory
   * on the stored item (`EventItem.slug`/`createdByAdminId`). The service layer resolves the
   * slug (via `SlugService`, checking uniqueness through this same repository's `getBySlug`)
   * before calling this method — slug generation/collision-handling is business logic, not
   * data access, so it does not belong inside the repository implementation.
   */
  create(input: CreateEventInput, slug: string, createdByAdminId: string): Promise<Event>;

  update(eventId: string, input: UpdateEventInput): Promise<Event>;

  /** Soft delete — sets `status: "cancelled"`, per DATABASE_SCHEMA.md's original design
   *  decision (still correct on DynamoDB: registrations/reminders/attendance under this
   *  event's partition are preserved either way). */
  cancel(eventId: string): Promise<Event>;

  /** Writes an `EVENT#<id>/SPEAKER#<speakerId>` link item colocated in the event's partition. */
  addSpeaker(eventId: string, speakerId: string, role?: string): Promise<void>;

  removeSpeaker(eventId: string, speakerId: string): Promise<void>;

  /** Query on the event's own partition, `SK begins_with "SPEAKER#"` — no GSI needed. */
  listSpeakers(eventId: string): Promise<Speaker[]>;
}
