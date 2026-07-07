import { z } from "zod";

const socialLinksSchema = z.object({
  linkedin: z.string().url().optional(),
  twitter: z.string().url().optional(),
  instagram: z.string().url().optional(),
  youtube: z.string().url().optional(),
  website: z.string().url().optional(),
});

export const createSpeakerSchema = z.object({
  name: z.string().min(2).max(100),
  bio: z.string().max(2000).optional(),
  credentials: z.array(z.string().min(1)).optional(),
  photoUrl: z.string().url().optional(),
  socialLinks: socialLinksSchema.optional(),
});

export const updateSpeakerSchema = createSpeakerSchema.partial();

export type CreateSpeakerInput = z.infer<typeof createSpeakerSchema>;
export type UpdateSpeakerInput = z.infer<typeof updateSpeakerSchema>;
