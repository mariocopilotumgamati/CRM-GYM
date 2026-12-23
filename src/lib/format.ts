export const TIME_ZONE = "America/Guatemala";

export function formatDate(date: Date | string, options?: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("es-GT", {
    timeZone: TIME_ZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
    ...options,
  }).format(new Date(date));
}

export function formatTime(date: Date | string) {
  return new Intl.DateTimeFormat("es-GT", {
    timeZone: TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(date));
}

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
/** Fecha civil guardada como YYYY-MM-DD (vigencias): «11 dic 2026». No pasa por zonas horarias. */
export function formatCivilDate(value: Date | string) {
  const iso = typeof value === "string" ? value : value.toISOString();
  const [year, month, day] = iso.slice(0, 10).split("-").map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}
/** Instante con fecha y hora de Guatemala: «17 dic 2026 · 14:30». */
export function formatDateTime(value: Date | string) {
  return `${formatDate(value, { month: "short" }).replace(/\./g, "")} · ${formatTime(value)}`;
}
/**
 * Teléfono legible a partir de dígitos con o sin «+»: «+502 4321 3191». El valor crudo se conserva para wa.me y la API;
 * esto es solo para mostrar. Números de otros países se agrupan por el código de 1 a 3 dígitos conocido o se dejan con «+».
 */
export function formatPhone(value: string) {
  const digits = value.replace(/\D/g, "");
  if (/^502\d{8}$/.test(digits)) return `+502 ${digits.slice(3, 7)} ${digits.slice(7)}`;
  if (/^\d{8}$/.test(digits)) return `+502 ${digits.slice(0, 4)} ${digits.slice(4)}`; // sin código: número local de Guatemala
  return digits ? `+${digits}` : value;
}

/** «1 visita», «3 visitas»: cantidad con su palabra en singular o plural. */
export function plural(count: number, one: string, many = `${one}s`) {
  return `${count} ${count === 1 ? one : many}`;
}

/**
 * Dinero para mostrar: «Q 1,234.50». Trabaja sobre el texto decimal ya calculado (Decimal o cadena) sin pasar por
 * coma flotante, redondea a 2 decimales y agrupa miles. Solo presentación: CSV, comprobantes y campos de formulario
 * conservan «1234.50».
 */
export function formatMoney(value: { toString(): string } | number | null | undefined) {
  const raw = String(value ?? "0").trim();
  const match = /^(-?)(\d+)(?:\.(\d*))?$/.exec(raw);
  if (!match) return `Q ${raw}`;
  const [, sign, whole, fraction = ""] = match;
  let cents = BigInt(whole) * 100n + BigInt((fraction + "00").slice(0, 2));
  if (fraction.length > 2 && Number(fraction[2]) >= 5) cents += 1n;
  const negative = sign === "-" && cents !== 0n;
  const units = (cents / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `Q ${negative ? "-" : ""}${units}.${(cents % 100n).toString().padStart(2, "0")}`;
}
