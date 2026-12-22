import { z } from "zod";

/** Texto de una línea o varias, sin caracteres de control (salvo saltos de línea) para mostrarse en una página pública. */
const text = (max: number, multiline = false) =>
  z
    .string()
    .max(max * 2)
    .transform((value) => {
      const clean = value.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "");
      if (!multiline) return clean.replace(/\s+/g, " ").trim();
      return clean
        .split("\n")
        .map((line) => line.replace(/[ \t]+/g, " ").trim())
        .join("\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
    })
    .refine((value) => value.length <= max, `Máximo ${max} caracteres.`);

const httpsUrl = z
  .string()
  .max(600)
  .transform((value) => value.trim())
  .refine((value) => {
    if (!value) return true;
    try {
      const url = new URL(value);
      return url.protocol === "https:" && !url.username && !url.password && value.length <= 300;
    } catch {
      return false;
    }
  }, "El enlace del mapa debe empezar con https:// y tener hasta 300 caracteres.");

export const publicPageSchema = z.object({
  publicPageEnabled: z.boolean().default(false),
  publicDescription: text(500, true),
  publicAddress: text(200),
  publicMapUrl: httpsUrl,
  publicHours: text(400, true),
  version: z.coerce.number().int().positive(),
});

/** Lo único que la página pública puede leer del gimnasio: nunca socios, pagos, empleados ni contactos internos. */
export type PublicGym = {
  slug: string;
  name: string;
  primaryColor: string | null;
  description: string;
  address: string;
  mapUrl: string;
  hours: string;
  whatsapp: string;
  plans: { id: string; name: string; durationDays: number; price: string }[];
};
