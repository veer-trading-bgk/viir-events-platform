import { z } from "zod";

const venueTypeTuple = ["online", "physical", "hybrid"] as const;

export const createVenueSchema = z.object({
  name: z.string().min(2).max(150),
  type: z.enum(venueTypeTuple),
  platform: z.string().max(100).optional(),
  joinUrl: z.string().url().optional(),
  addressLine: z.string().max(300).optional(),
  city: z.string().max(100).optional(),
  state: z.string().max(100).optional(),
  country: z.string().max(100).optional(),
  mapUrl: z.string().url().optional(),
  defaultCapacity: z.number().int().positive().optional(),
});

export const updateVenueSchema = createVenueSchema.partial();

export type CreateVenueInput = z.infer<typeof createVenueSchema>;
export type UpdateVenueInput = z.infer<typeof updateVenueSchema>;
