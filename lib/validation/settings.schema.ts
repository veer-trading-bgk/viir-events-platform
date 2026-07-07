import { z } from "zod";

export const updateSettingsSchema = z.object({
  siteName: z.string().min(1).optional(),
  defaultMetaPixelId: z.string().optional(),
  defaultGa4Id: z.string().optional(),
  defaultGtmId: z.string().optional(),
  defaultTimezone: z.string().min(1).optional(),
  defaultOgImageUrl: z.string().url().optional(),
  contactEmail: z.string().email().optional(),
  contactPhone: z.string().optional(),
  socialLinks: z
    .object({
      facebook: z.string().url().optional(),
      instagram: z.string().url().optional(),
      linkedin: z.string().url().optional(),
      twitter: z.string().url().optional(),
    })
    .optional(),
  complianceDisclaimer: z.string().optional(),
  featureFlags: z.record(z.boolean()).optional(),
});

export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>;
