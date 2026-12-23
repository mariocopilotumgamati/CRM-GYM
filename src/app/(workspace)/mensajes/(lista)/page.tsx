import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Pill } from "@/components/status-pill";
import { formatDateTime, formatPhone } from "@/lib/format";
import { requireSession } from "@/lib/auth/session";
import { listAssistedMessages } from "@/services/messages";
export default async function Messages() {
  const ctx = await requireSession();
  const rows = await listAssistedMessages(ctx);
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>WhatsApp asistido</h1>
          <p>Últimos 100 mensajes. Preparar no significa enviar. El envío se realiza manualmente en WhatsApp.</p>
        </div>
      </div>
      {rows.length > 0 && (
        <ul className="card wa-list">
          {rows.map((m) => (
            <li key={m.id}>
              <Link href={`/mensajes/${m.id}`}>
                <span className="wa-avatar" aria-hidden="true">
                  {m.customer.firstName.slice(0, 1)}
                </span>
                <span className="wa-list-main">
                  <strong>
                    {m.customer.firstName} {m.customer.lastName}
                  </strong>
                  <small>
                    {formatPhone(m.phone)} · {formatDateTime(m.createdAt)}
                  </small>
                </span>
                <Pill tone={m.status === "PREPARED" ? "warn" : m.status === "MANUAL_REPORTED" ? "info" : "neutral"}>
                  {m.status === "PREPARED"
                    ? "Pendiente de envío manual"
                    : m.status === "MANUAL_REPORTED"
                      ? "Envío declarado, no verificado"
                      : "Cancelado"}
                </Pill>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {!rows.length && (
        <EmptyState
          icon={MessageCircle}
          title="Aún no hay mensajes"
          hint="Prepara un mensaje desde la ficha de un cliente con consentimiento y número WhatsApp."
        />
      )}
    </>
  );
}
