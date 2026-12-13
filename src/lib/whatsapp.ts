/** Eight-digit local numbers belong to Guatemala; others require international format. */
export function whatsappNumber(value: string): string {
  const digits = value.trim().replace(/[\s()+-]/g, "");
  const number = /^\d{8}$/.test(digits) ? `502${digits}` : digits;
  if (!/^[1-9]\d{8,14}$/.test(number)) throw new Error("Número WhatsApp inválido");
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
