import { AppError } from "@/lib/errors";

/**
 * Eight-digit local numbers belong to Guatemala; others require international format (9 a 15 dígitos, igual que
 * `WHATSAPP_INPUT`). Lanza un `AppError` para que la pantalla muestre qué corregir y no un fallo de conexión.
 */
export function whatsappNumber(value: string): string {
  const international = value.trim().startsWith("+");
  const digits = value.trim().replace(/[\s()+-]/g, "");
  // Con «+» el número ya trae su país: nunca se le antepone 502.
  const number = !international && /^\d{8}$/.test(digits) ? `502${digits}` : digits;
  if (!/^[1-9]\d{8,14}$/.test(number))
    throw new AppError(
      "INVALID_WHATSAPP",
      "El WhatsApp del socio no es válido. Corrígelo en su ficha: 8 dígitos para Guatemala o + y código de país.",
      400,
    );
  return number;
}
/** Solo presentación: 50255123456 (o 55123456) → +502 5512 3456. */
export function prettyPhone(value: string): string {
  const digits = value.replace(/\D/g, "");
  const full = digits.length === 8 ? `502${digits}` : digits;
  return /^502\d{8}$/.test(full) ? `+502 ${full.slice(3, 7)} ${full.slice(7)}` : `+${full}`;
}
export function whatsappLink(phone: string, text: string) {
  return `https://wa.me/${whatsappNumber(phone)}?text=${encodeURIComponent(text)}`;
}
