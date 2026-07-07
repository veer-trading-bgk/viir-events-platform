import { z } from "zod";
import { VALIDATION } from "@/constants/validation";

export const adminLoginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z
    .string()
    .min(VALIDATION.PASSWORD_MIN_LENGTH, `Password must be at least ${VALIDATION.PASSWORD_MIN_LENGTH} characters`),
});

export type AdminLoginInput = z.infer<typeof adminLoginSchema>;
