import Link from "next/link";
import { MessageCircle } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { StatusPill } from "@/components/status-pill";
import { requireSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
export default async function Messages() {
  const ctx = await requireSession();
  const rows = await getDb().assistedMessage.findMany({
    where: { gymId: ctx.gym.id, ...(ctx.user.role === "STAFF" ? { actorId: ctx.user.id } : {}) },
    include: { customer: { select: { firstName: true, lastName: true } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>WhatsApp asistido</h1>
          <p>Últimos 100 mensajes. Preparar no significa enviar. El envío se realiza manualmente en WhatsApp.</p>
        </div>
      </div>
      {rows.map((m) => (
        <p key={m.id}>
          <Link className="record-link" href={`/mensajes/${m.id}`}>
            {m.customer.firstName} {m.customer.lastName}
          </Link>{" "}
          <StatusPill
            status={m.status === "MANUAL_REPORTED" ? "INFO" : m.status}
            label={
              m.status === "PREPARED"
                ? "Pendiente de envío manual"
                : m.status === "MANUAL_REPORTED"
                  ? "Envío declarado, no verificado"
                  : "Cancelado"
            }
          />
        </p>
      ))}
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
