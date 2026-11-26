/** Eight-digit local numbers belong to Guatemala; others require international format. */
export function whatsappNumber(value: string): string {
  const digits = value.trim().replace(/[\s()+-]/g, "");
  const number = /^\d{8}$/.test(digits) ? `502${digits}` : digits;
  if (!/^[1-9]\d{8,14}$/.test(number)) throw new Error("Número WhatsApp inválido");
  return number;
}
export function whatsappLink(phone: string, text: string) {
  return `https://wa.me/${whatsappNumber(phone)}?text=${encodeURIComponent(text)}`;
}
