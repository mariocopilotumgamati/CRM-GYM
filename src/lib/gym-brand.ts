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

/** Superficie más clara del tema oscuro (tarjeta suave): el texto de marca debe leerse sobre ella. */
export const DARK_SURFACE = "#1A271F";
const MIN_CONTRAST = 4.8; // 4.8 y no 4.5: deja margen para fondos grises y las píldoras teñidas.

const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const fromLinear = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

type Oklch = { l: number; c: number; h: number };

function hexToOklch(color: string): Oklch {
  const [r, g, b] = channels(color).map((v) => toLinear(v / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { l: L, c: Math.hypot(A, B), h: Math.atan2(B, A) };
}

function oklchToLinear({ l, c, h }: Oklch) {
  const a = c * Math.cos(h);
  const b = c * Math.sin(h);
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
  ];
}

const inGamut = (rgb: number[]) => rgb.every((v) => v >= -0.0005 && v <= 1.0005);

/** Hex del color OKLCH; si el croma no cabe en sRGB se reduce (tono y luminosidad se conservan). */
function oklchToHex(color: Oklch): string {
  let lo = 0;
  let hi = color.c;
  let rgb = oklchToLinear(color);
  if (!inGamut(rgb)) {
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (inGamut(oklchToLinear({ ...color, c: mid }))) lo = mid;
      else hi = mid;
    }
    rgb = oklchToLinear({ ...color, c: lo });
  }
  return `#${rgb
    .map((v) =>
      Math.round(Math.min(1, Math.max(0, fromLinear(Math.min(1, Math.max(0, v))))) * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`.toUpperCase();
}

const luminance = (color: string) => {
  const [r, g, b] = channels(color).map((v) => toLinear(v / 255));
  return r * 0.2126 + g * 0.7152 + b * 0.0722;
};

/** Contraste WCAG entre dos colores hexadecimales. */
export function contrastBetween(a: string, b: string) {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/**
 * Mueve solo la luminosidad (en OKLCH) hasta que el color contraste con la superficie, conservando tono y croma.
 * Oscurecer o aclarar en RGB desvía el tono (un amarillo oscurecido se vuelve marrón sucio); en OKLCH no.
 */
function withContrast(color: string, surface: string, direction: "darker" | "lighter"): string {
  if (contrastBetween(color, surface) >= MIN_CONTRAST) return color.toUpperCase();
  const base = hexToOklch(color);
  const ok = (l: number) => contrastBetween(oklchToHex({ ...base, l }), surface) >= MIN_CONTRAST;
  let [lo, hi] = direction === "darker" ? [0, base.l] : [base.l, 1];
  for (let i = 0; i < 28; i++) {
    const mid = (lo + hi) / 2;
    if (direction === "darker" ? ok(mid) : !ok(mid)) lo = mid;
    else hi = mid;
  }
  const result = oklchToHex({ ...base, l: direction === "darker" ? lo : hi });
  if (contrastBetween(result, surface) >= MIN_CONTRAST) return result;
  return direction === "darker" ? "#000000" : "#FFFFFF";
}

/**
 * Tono de la marca legible como texto y relleno sobre las superficies claras. Si el color ya contrasta se respeta;
 * si es claro pero tiene tono (amarillo, celeste…) se oscurece conservándolo; si es casi blanco o gris muy claro
 * devuelve null y se usa el verde de la paleta, porque no hay tono que conservar.
 */
export function readableBrand(color: string): string | null {
  if (contrastOnWhite(color) >= MIN_CONTRAST) return color.toUpperCase();
  const rgb = channels(color);
  if (Math.max(...rgb) - Math.min(...rgb) < 32 && Math.min(...rgb) > 190) return null;
  return withContrast(color, "#FFFFFF", "darker");
}

/** Tono de la marca legible como texto e iconos sobre las superficies oscuras (aclara sin perder el tono). */
export function readableBrandOnDark(color: string): string {
  return withContrast(color, DARK_SURFACE, "lighter");
}

/** Variables CSS de la marca: texto e iconos con el tono legible de cada tema; el relleno de botones conserva el color original en oscuro. */
export function brandVariables(color: string | null | undefined): Record<string, string> | null {
  if (!color) return null;
  const light = readableBrand(color);
  if (!light) return null;
  const onDark = readableBrandOnDark(color);
  // Negro o gris casi negro: no aporta un tono y chocaría con la superficie bosque (botones y enlaces negros fuera de
  // paleta). Se usa el acento de la paleta; el logo y el nombre del gimnasio siguen siendo suyos.
  const rgb = channels(color);
  if (Math.max(...rgb) < 90 && Math.max(...rgb) - Math.min(...rgb) < 32) return null;
  // Si el color ya se lee bien no se toca: el mismo valor en ambos temas.
  const both = (a: string, b: string) => (a.toUpperCase() === b.toUpperCase() ? b : `light-dark(${a}, ${b})`);
  return {
    "--accent": both(light, onDark),
    "--brand": both(light, color),
    "--accent-soft": both(`${light}18`, `${onDark}18`),
    "--brand-foreground": both(brandForeground(light), brandForeground(color)),
  };
}
