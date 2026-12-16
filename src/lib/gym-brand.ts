import { z } from "zod";

export const MAX_LOGO_BYTES = 512 * 1024;
export const brandSchema = z.object({
  name: z.string().trim().min(1).max(120),
  primaryColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "Usa un color hexadecimal de seis dígitos.")
    .transform((v) => v.toUpperCase()),
  version: z.coerce.number().int().positive(),
  requestKey: z.string().uuid(),
  removeLogo: z.boolean().default(false),
});

export type GymBrand = { name: string; primaryColor: string | null; version: number; logoUrl: string | null };
export type LogoFile = { bytes: Uint8Array; mimeType: string };

export function brandForeground(color: string) {
  const channels = [1, 3, 5]
    .map((start) => parseInt(color.slice(start, start + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722 > 0.179 ? "#000000" : "#FFFFFF";
}
