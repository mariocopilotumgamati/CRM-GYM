import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, IdCard, MessageCircle } from "lucide-react";
import { requireSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { formatDateTime, formatPhone } from "@/lib/format";
import { Pill, type PillTone } from "@/components/status-pill";
import { buttonVariants } from "@/components/ui/button";
import { RecordForm } from "@/components/record-form";

const status: Record<string, { tone: PillTone; label: string }> = {
  PREPARED: { tone: "warn", label: "Pendiente de envío manual" },
  MANUAL_REPORTED: { tone: "info", label: "Envío declarado, no verificado por WhatsApp" },
  CANCELLED: { tone: "neutral", label: "Cancelado" },
};

export default async function Message({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireSession();
  const { id } = await params;
  const m = await getDb().assistedMessage.findFirst({
    where: { id, gymId: ctx.gym.id, ...(ctx.user.role === "STAFF" ? { actorId: ctx.user.id } : {}) },
    include: { customer: { select: { firstName: true, lastName: true } } },
  });
  if (!m) notFound();
  const name = `${m.customer.firstName} ${m.customer.lastName}`;
  const state = status[m.status] ?? status.CANCELLED;
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Mensaje preparado</h1>
          <p>Revisa el texto, ábrelo en WhatsApp y registra el resultado. Preparar no significa enviar.</p>
        </div>
        <Pill tone={state.tone}>{state.label}</Pill>
      </div>
      <div className="wa-detail">
        <section className="card wa-preview" aria-label="Vista previa del mensaje">
          <header className="wa-contact">
            <span className="wa-avatar" aria-hidden="true">
              {name.slice(0, 1)}
            </span>
            <div>
              <strong>{name}</strong>
              <span>
                {formatPhone(m.phone)} · preparado el {formatDateTime(m.createdAt)}
              </span>
            </div>
          </header>
          <div className="wa-chat">
            <p className="wa-bubble">{m.body}</p>
          </div>
        </section>
        <aside className="card wa-actions">
          {m.status === "PREPARED" ? (
            <>
              <a
                className={`${buttonVariants()} wa-open`}
                href={`/api/messages/${id}/open`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <MessageCircle size={16} aria-hidden="true" /> Abrir borrador en WhatsApp
              </a>
              <p className="wa-note">
                Revisa destinatario y texto antes de pulsar Enviar. Adjunta el QR o recibo descargado de la ficha; no se
                adjuntan automáticamente.
              </p>
              <RecordForm
                operation="message-status"
                hidden={{ id }}
                fields={[
                  {
                    name: "status",
                    label: "Resultado manual",
                    options: [
                      { value: "MANUAL_REPORTED", label: "Declaro que envié el mensaje" },
                      { value: "CANCELLED", label: "Cancelar preparación" },
                    ],
                  },
                  {
                    name: "acknowledged",
                    label: "Confirmo el resultado. No acredita entrega ni lectura.",
                    type: "checkbox",
                    required: true,
                  },
                ]}
                submit="Registrar resultado"
              />
            </>
          ) : (
            <p className="wa-note">{state.label}.</p>
          )}
          <nav className="wa-links" aria-label="Más acciones">
            <Link className={buttonVariants({ variant: "outline" })} href={`/clientes/${m.customerId}`}>
              <IdCard size={16} aria-hidden="true" /> Ficha, QR y recibos
            </Link>
            <Link className={buttonVariants({ variant: "ghost" })} href="/mensajes">
              <ArrowLeft size={16} aria-hidden="true" /> Volver a mensajes
            </Link>
          </nav>
        </aside>
      </div>
    </>
  );
}
