import { ENTITY_TYPE } from "@/constants/db";
import { Keys } from "@/lib/db/keys";
import type { Venue } from "@/types/venue";
import type { FullItemEnvelope } from "./base";

export interface VenueItem extends FullItemEnvelope, Venue {
  entityType: typeof ENTITY_TYPE.VENUE;
}

export function toVenueItem(venue: Venue): VenueItem {
  return {
    ...Keys.venue(venue.id),
    entityType: ENTITY_TYPE.VENUE,
    ...venue,
  };
}

export function fromVenueItem(item: VenueItem): Venue {
  const { PK: _PK, SK: _SK, entityType: _entityType, ...venue } = item;
  return venue;
}
