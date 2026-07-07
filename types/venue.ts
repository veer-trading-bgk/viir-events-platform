import type { ID, Timestamps } from "./common";

/**
 * Not centralized in constants/ — this is a small, closed set specific to the Venue entity
 * rather than a cross-cutting status/role concept, so it lives beside the type it describes.
 */
export type VenueType = "online" | "physical" | "hybrid";

/** Matches DATABASE_SCHEMA.md `Venue`. */
export interface Venue extends Timestamps {
  id: ID;
  name: string;
  type: VenueType;
  platform: string | null;
  joinUrl: string | null;
  addressLine: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  mapUrl: string | null;
  defaultCapacity: number | null;
}
