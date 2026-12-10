/** Textos del envío asistido del QR por WhatsApp. Nunca incluyen el contenido del QR ni datos sensibles. */
export type QrMessageKind = "welcome" | "reentry";
export const qrMessageKinds: { value: QrMessageKind; label: string }[] = [
  { value: "welcome", label: "Bienvenida" },
  { value: "reentry", label: "Reingreso" },
];
const until = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("es-GT", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export function qrMessageText(kind: QrMessageKind, input: { name: string; gym: string; validUntil?: string | null }) {
  const vigencia = input.validUntil ? ` Tu membresía está vigente hasta el ${until(input.validUntil)}.` : "";
  return kind === "welcome"
    ? `Hola ${input.name}, ¡bienvenido/a a ${input.gym}! 💪 Te enviamos tu código QR personal: muéstralo en recepción cada vez que vengas.${vigencia} ¡Te esperamos!`
    : `Hola ${input.name}, ¡qué gusto tenerte de vuelta en ${input.gym}! 💪 Este es tu código QR para volver a entrar: muéstralo en recepción.${vigencia} ¡Nos vemos pronto!`;
}
/** Reingreso si ya tuvo una membresía pagada que terminó antes de hoy; de lo contrario, bienvenida. */
export function defaultQrKind(history: { endDate: Date; paid: boolean }[], today: string): QrMessageKind {
  return history.some(m => m.paid && m.endDate.toISOString().slice(0, 10) < today) ? "reentry" : "welcome";
}
