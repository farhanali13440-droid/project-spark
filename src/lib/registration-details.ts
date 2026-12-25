import { z } from "zod";

export const registrationDetailsSchema = z.object({
  full_name: z.string().trim().min(2).max(100),
  whatsapp: z.string().trim().regex(/^\+?[0-9\s-]{10,16}$/),
  email: z.string().trim().email().max(255),
  city: z.string().trim().min(2).max(100),
  learn_goal: z.string().trim().max(1000).optional(),
});
export const leadCredentialsSchema = z.object({ id: z.string().uuid(), token: z.string().uuid() });
