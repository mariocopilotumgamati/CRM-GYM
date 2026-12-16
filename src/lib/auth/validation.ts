import { z } from "zod";

export const loginSchema = z.object({
  gymSlug: z
    .string()
    .trim()
    .toLowerCase()
    .min(1)
    .max(80)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .optional(),
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(128),
});

export const newPasswordSchema = z.string().min(12, "Usa al menos 12 caracteres.").max(128);

export type LoginInput = z.infer<typeof loginSchema>;
