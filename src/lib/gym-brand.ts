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

const channels = (color: string) => [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16));

/** Contraste WCAG del color contra blanco (1 = igual de claro, 21 = negro). */
export function contrastOnWhite(color: string) {
  const [r, g, b] = channels(color)
    .map((v) => v / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 1.05 / (r * 0.2126 + g * 0.7152 + b * 0.0722 + 0.05);
}

/**
 * Tono de la marca legible como texto y relleno sobre las superficies claras. Si el color ya contrasta se respeta;
 * si es claro pero tiene tono (amarillo, celeste…) se oscurece conservándolo; si es casi blanco o gris muy claro
 * devuelve null y se usa el verde de la paleta, porque no hay tono que conservar.
 */
export function readableBrand(color: string): string | null {
  // 4.8 y no 4.5: deja margen para el fondo gris y los fondos teñidos de las píldoras.
  if (contrastOnWhite(color) >= 4.8) return color.toUpperCase();
  const rgb = channels(color);
  const max = Math.max(...rgb),
    min = Math.min(...rgb);
  if (max - min < 32 && min > 190) return null;
  let factor = 1;
  let shade = color;
  while (contrastOnWhite(shade) < 4.8 && factor > 0.05) {
    factor -= 0.02;
    shade = `#${rgb
      .map((v) =>
        Math.round(v * factor)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")}`;
  }
  return shade.toUpperCase();
}

/** Variables CSS de la marca: en claro usa el tono legible y en oscuro el color original. */
export function brandVariables(color: string | null | undefined): Record<string, string> | null {
  if (!color) return null;
  const light = readableBrand(color);
  if (!light) return null;
  // Negro o gris casi negro: no aporta un tono y chocaría con la superficie bosque (botones y enlaces negros fuera de
  // paleta). Se usa el acento de la paleta; el logo y el nombre del gimnasio siguen siendo suyos.
  const rgb = channels(color);
  if (Math.max(...rgb) < 90 && Math.max(...rgb) - Math.min(...rgb) < 32) return null;
  // Si el color ya se lee bien no se toca: el mismo valor en ambos temas.
  const both = (a: string, b: string) => (a.toUpperCase() === b.toUpperCase() ? b : `light-dark(${a}, ${b})`);
  return {
    "--accent": both(light, color),
    "--brand": both(light, color),
    "--accent-soft": both(`${light}18`, `${color}18`),
    "--brand-foreground": both(brandForeground(light), brandForeground(color)),
  };
}
