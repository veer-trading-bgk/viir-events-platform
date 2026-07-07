import { ENTITY_TYPE } from "@/constants/db";
import { Keys } from "@/lib/db/keys";
import type { Speaker } from "@/types/speaker";
import type { FullItemEnvelope } from "./base";

export interface SpeakerItem extends FullItemEnvelope, Speaker {
  entityType: typeof ENTITY_TYPE.SPEAKER;
}

export function toSpeakerItem(speaker: Speaker): SpeakerItem {
  return {
    ...Keys.speaker(speaker.id),
    entityType: ENTITY_TYPE.SPEAKER,
    ...speaker,
  };
}

export function fromSpeakerItem(item: SpeakerItem): Speaker {
  const { PK: _PK, SK: _SK, entityType: _entityType, ...speaker } = item;
  return speaker;
}
