import type { Speaker } from "@/types";
import type { CursorPaginationParams, CursorPaginationResult } from "@/types/common";

/** Interface only — no implementation (Milestone 3+). */
export interface SpeakerRepository {
  /** GetItem on the `SPEAKERS` directory partition. */
  getById(speakerId: string): Promise<Speaker | null>;

  /** Query on the `SPEAKERS` directory partition — safe as a single query because Speaker is
   *  bounded reference data (see docs/DYNAMODB_SCHEMA.md's "directory pattern"). */
  list(params?: CursorPaginationParams): Promise<CursorPaginationResult<Speaker>>;

  create(speaker: Omit<Speaker, "id" | "createdAt" | "updatedAt">): Promise<Speaker>;

  update(speakerId: string, patch: Partial<Speaker>): Promise<Speaker>;

  /** Also responsible for propagating the updated snapshot fields onto every
   *  `EVENT#<id>/SPEAKER#<speakerId>` link item for events this speaker is currently assigned
   *  to (the denormalization fan-out documented in event.model.ts) — an implementation detail
   *  of Milestone 3+, not part of this interface's contract. */
  delete(speakerId: string): Promise<void>;
}
