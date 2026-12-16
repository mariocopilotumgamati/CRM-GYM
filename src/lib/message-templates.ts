/** Plantillas fijas del envío asistido desde las filas de socios. Sin datos sensibles. */
export type MessageTemplateKey = "greeting" | "renewal" | "payment" | "missing";

export const messageTemplates: { value: MessageTemplateKey; label: string }[] = [
  { value: "greeting", label: "Saludo" },
  { value: "renewal", label: "Renovación" },
  { value: "payment", label: "Cobro pendiente" },
  { value: "missing", label: "Te extrañamos" },
];

const day = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("es-GT", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });

export function messageText(
  key: MessageTemplateKey,
  input: { name: string; gym: string; endDate?: string | null; today: string },
) {
  const name = input.name.trim().split(/\s+/)[0];
  if (key === "renewal") {
    const when = !input.endDate
      ? "está por vencer"
      : input.endDate < input.today
        ? `venció el ${day(input.endDate)}`
        : `vence el ${day(input.endDate)}`;
    return `Hola ${name}, tu membresía en ${input.gym} ${when}. ¿Te ayudamos a renovarla?`;
  }
  if (key === "payment") return `Hola ${name}, tienes un pago pendiente en ${input.gym}. Cuando gustes lo completamos.`;
  if (key === "missing") return `Hola ${name}, hace días no te vemos en ${input.gym}. ¡Te esperamos! 💪`;
  return `Hola ${name}, te saludamos de ${input.gym}. ¿Cómo podemos ayudarte?`;
}
