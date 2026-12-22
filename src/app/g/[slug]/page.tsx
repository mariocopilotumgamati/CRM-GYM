import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CalendarClock, Clock, MapPin, MessageCircle } from "lucide-react";
import { brandVariables } from "@/lib/gym-brand";
import { formatMoney } from "@/lib/format";
import { whatsappLink } from "@/lib/whatsapp";
import { buildFaq, buildJsonLd, jsonLdScript, pageUrl } from "@/lib/public-page-seo";
import { applicationOrigin } from "@/lib/security/origin";
import { getPublicGym } from "@/services/public-page";

type Params = { params: Promise<{ slug: string }> };

function contactLink(phone: string, name: string) {
  if (!phone) return null;
  try {
    return whatsappLink(phone, `Hola, quiero información sobre ${name}.`);
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const gym = await getPublicGym((await params).slug);
  // Sin página publicada no se ofrece nada que indexar.
  if (!gym) return { title: "Página no disponible", robots: { index: false, follow: false } };
  const summary = gym.description.replace(/\s+/g, " ").slice(0, 155);
  const origin = applicationOrigin();
  const title = `${gym.name} · Planes, horario y contacto`;
  const description = summary || `Planes, horario y contacto de ${gym.name}.`;
  return {
    metadataBase: new URL(origin),
    // «absolute»: el título del panel («| MASTER GYM») no debe añadirse a la página de un gimnasio.
    title: { absolute: title },
    description,
    alternates: { canonical: pageUrl(origin, gym.slug) },
    robots: { index: true, follow: true },
    openGraph: {
      type: "website",
      locale: "es_GT",
      siteName: gym.name,
      title,
      description,
      url: pageUrl(origin, gym.slug),
    },
  };
}

/** Página pública del gimnasio: solo datos publicados por su ADMIN y planes activos con su precio real. */
export default async function PublicGymPage({ params }: Params) {
  const gym = await getPublicGym((await params).slug);
  if (!gym) notFound();
  const brand = brandVariables(gym.primaryColor);
  const contact = contactLink(gym.whatsapp, gym.name);
  const faq = buildFaq(gym);
  return (
    <main
      className="public-page"
      data-custom-brand={brand ? "true" : undefined}
      style={brand ? (brand as React.CSSProperties) : undefined}
    >
      <header className="public-hero">
        <h1>{gym.name}</h1>
        {gym.description && <p className="public-lead">{gym.description}</p>}
        {contact && (
          <a className="public-cta" href={contact} target="_blank" rel="noopener noreferrer">
            <MessageCircle size={18} aria-hidden="true" /> Escríbenos por WhatsApp
          </a>
        )}
      </header>

      {gym.plans.length > 0 && (
        <section aria-labelledby="planes">
          <h2 id="planes">Planes</h2>
          <ul className="public-plans">
            {gym.plans.map((plan) => (
              <li key={plan.id}>
                <h3>{plan.name}</h3>
                <p className="public-price">{formatMoney(plan.price)}</p>
                <p className="public-meta">
                  <CalendarClock size={16} aria-hidden="true" /> {plan.durationDays}{" "}
                  {plan.durationDays === 1 ? "día" : "días"}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {(gym.hours || gym.address) && (
        <section className="public-info" aria-labelledby="visitanos">
          <h2 id="visitanos">Visítanos</h2>
          {gym.hours && (
            <div>
              <h3>
                <Clock size={16} aria-hidden="true" /> Horario
              </h3>
              <p className="public-hours">{gym.hours}</p>
            </div>
          )}
          {gym.address && (
            <div>
              <h3>
                <MapPin size={16} aria-hidden="true" /> Dirección
              </h3>
              <p>{gym.address}</p>
              {gym.mapUrl && (
                <a href={gym.mapUrl} target="_blank" rel="noopener noreferrer">
                  Ver en el mapa
                </a>
              )}
            </div>
          )}
        </section>
      )}

      {faq.length > 0 && (
        <section className="public-faq" aria-labelledby="preguntas">
          <h2 id="preguntas">Preguntas frecuentes</h2>
          <dl>
            {faq.map((item) => (
              <div key={item.question}>
                <dt>{item.question}</dt>
                <dd>{item.answer}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdScript(buildJsonLd(gym, applicationOrigin())) }}
      />

      <footer className="public-footer">
        <p>© {gym.name}</p>
      </footer>
    </main>
  );
}
