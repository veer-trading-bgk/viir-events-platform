import type { Venue } from "@/types";
import type { CursorPaginationParams, CursorPaginationResult } from "@/types/common";

/** Interface only — no implementation (Milestone 3+). */
export interface VenueRepository {
  /** GetItem on the `VENUES` directory partition. */
  getById(venueId: string): Promise<Venue | null>;

  /** Query on the `VENUES` directory partition — bounded reference data, one query. */
  list(params?: CursorPaginationParams): Promise<CursorPaginationResult<Venue>>;

  create(venue: Omit<Venue, "id" | "createdAt" | "updatedAt">): Promise<Venue>;

  update(venueId: string, patch: Partial<Venue>): Promise<Venue>;

  delete(venueId: string): Promise<void>;
}
