import { formatMoney } from "@/lib/format";
import type { PublicGym } from "@/lib/public-page";
import { prettyPhone, whatsappNumber } from "@/lib/whatsapp";

/** Solo texto armado con lo que el gimnasio publicó. No se inventa nada: sin dato, no hay pregunta ni línea. */

const days = (n: number) => `${n} ${n === 1 ? "día" : "días"}`;

function phoneOf(gym: PublicGym) {
  if (!gym.whatsapp) return null;
  try {
    return whatsappNumber(gym.whatsapp);
  } catch {
    return null;
  }
}

export function pageUrl(origin: string, slug: string) {
  return `${origin}/g/${slug}`;
}

export function planLine(plan: PublicGym["plans"][number]) {
  return `${plan.name}: ${formatMoney(plan.price)} por ${days(plan.durationDays)}`;
}

export type Faq = { question: string; answer: string };

export function buildFaq(gym: PublicGym): Faq[] {
  const faq: Faq[] = [];
  if (gym.plans.length)
    faq.push({
      question: `¿Cuánto cuesta entrenar en ${gym.name}?`,
      answer: `${gym.plans.map(planLine).join(". ")}.`,
    });
  if (gym.hours)
    faq.push({ question: `¿Cuál es el horario de ${gym.name}?`, answer: gym.hours.replace(/\s*\n\s*/g, ". ") });
  if (gym.address) faq.push({ question: `¿Dónde queda ${gym.name}?`, answer: gym.address });
  const phone = phoneOf(gym);
  if (phone)
    faq.push({
      question: `¿Cómo contacto a ${gym.name}?`,
      answer: `Por WhatsApp al ${prettyPhone(phone)}.`,
    });
  return faq;
}

/** JSON-LD `ExerciseGym` con los mismos registros que se ven en la página. Sin reseñas ni valoraciones. */
export function buildJsonLd(gym: PublicGym, origin: string) {
  const url = pageUrl(origin, gym.slug);
  const phone = phoneOf(gym);
  return {
    "@context": "https://schema.org",
    "@type": "ExerciseGym",
    name: gym.name,
    url,
    ...(gym.description ? { description: gym.description } : {}),
    ...(phone ? { telephone: `+${phone}` } : {}),
    ...(gym.address ? { address: { "@type": "PostalAddress", streetAddress: gym.address, addressCountry: "GT" } } : {}),
    ...(gym.mapUrl ? { hasMap: gym.mapUrl } : {}),
    ...(gym.plans.length
      ? {
          makesOffer: gym.plans.map((plan) => ({
            "@type": "Offer",
            name: `${plan.name} (${days(plan.durationDays)})`,
            price: plan.price,
            priceCurrency: "GTQ",
            url,
          })),
        }
      : {}),
  };
}

/** Serializa JSON-LD seguro para incrustarlo en un <script>: `<` se escapa para que nada cierre la etiqueta. */
export function jsonLdScript(data: unknown) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

/** `llms.txt`: resumen en texto plano para asistentes de IA, generado de la base igual que la página. */
export function buildLlmsTxt(gym: PublicGym, origin: string) {
  const lines = [`# ${gym.name}`, ""];
  if (gym.description) lines.push(`> ${gym.description.replace(/\s*\n\s*/g, " ")}`, "");
  lines.push(`Página oficial: ${pageUrl(origin, gym.slug)}`, "");
  if (gym.plans.length) lines.push("## Planes", ...gym.plans.map((plan) => `- ${planLine(plan)}`), "");
  if (gym.hours) lines.push("## Horario", gym.hours, "");
  if (gym.address) lines.push("## Dirección", gym.address, ...(gym.mapUrl ? [`Mapa: ${gym.mapUrl}`] : []), "");
  const phone = phoneOf(gym);
  if (phone) lines.push("## Contacto", `WhatsApp: ${prettyPhone(phone)} (https://wa.me/${phone})`, "");
  lines.push("Precios en quetzales (GTQ), tomados del sistema del gimnasio.");
  return `${lines.join("\n")}\n`;
}
