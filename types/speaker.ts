import type { ID, Timestamps } from "./common";

export interface SpeakerSocialLinks {
  linkedin?: string;
  twitter?: string;
  instagram?: string;
  youtube?: string;
  website?: string;
}

/** Matches DATABASE_SCHEMA.md `Speaker`. */
export interface Speaker extends Timestamps {
  id: ID;
  name: string;
  bio: string | null;
  credentials: string[];
  photoUrl: string | null;
  socialLinks: SpeakerSocialLinks;
}
