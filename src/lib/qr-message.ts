/** Textos del envío asistido del QR por WhatsApp. Nunca incluyen el contenido del QR ni datos sensibles. */
export type QrMessageKind = "paid" | "welcome" | "reentry";
export const qrMessageKinds: { value: QrMessageKind; label: string }[] = [
  { value: "paid", label: "Pago y acceso" },
  { value: "welcome", label: "Bienvenida" },
  { value: "reentry", label: "Reingreso" },
];
const until = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("es-GT", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

export function qrMessageText(
  kind: QrMessageKind,
  input: { name: string; gym: string; validUntil?: string | null; planName?: string | null },
) {
  const vigencia = input.validUntil ? ` Tu membresía está vigente hasta el ${until(input.validUntil)}.` : "";
  if (kind === "paid") {
    const plan = input.planName ? ` Tu plan ${input.planName} ya está activo.` : "";
    return `Hola ${input.name}, ¡recibimos tu pago en ${input.gym}! ✅${plan}${vigencia} Para entrar, muestra el QR de este mensaje en recepción; es personal, no lo compartas.`;
  }
  return kind === "welcome"
    ? `Hola ${input.name}, ¡bienvenido/a a ${input.gym}! 💪 Aquí está tu QR: muéstralo en recepción para entrar.${vigencia}`
    : `Hola ${input.name}, ¡qué gusto tenerte de vuelta en ${input.gym}! 💪 Aquí está tu QR: muéstralo en recepción para entrar.${vigencia}`;
}
/** Pago y acceso si cobró en los últimos días; reingreso si ya tuvo una membresía pagada que terminó antes de hoy; de lo contrario, bienvenida. */
export function defaultQrKind(
  history: { endDate: Date; paid: boolean }[],
  today: string,
  paidRecently = false,
): QrMessageKind {
  if (paidRecently) return "paid";
  return history.some((m) => m.paid && m.endDate.toISOString().slice(0, 10) < today) ? "reentry" : "welcome";
}
