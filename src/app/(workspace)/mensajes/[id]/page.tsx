import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { RecordForm } from "@/components/record-form";
export default async function Message({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireSession();
  const { id } = await params;
  const m = await getDb().assistedMessage.findFirst({
    where: { id, gymId: ctx.gym.id, ...(ctx.user.role === "STAFF" ? { actorId: ctx.user.id } : {}) },
    include: { customer: { select: { firstName: true, lastName: true } } },
  });
  if (!m) notFound();
  return (
    <section className="card record-card">
      <h1>Mensaje preparado</h1>
      <p>
        {m.customer.firstName} {m.customer.lastName} · +{m.phone}
      </p>
      <p style={{ whiteSpace: "pre-wrap" }}>{m.body}</p>
      <p>
        {m.status === "PREPARED"
          ? "Pendiente de envío manual"
          : m.status === "MANUAL_REPORTED"
            ? "Envío declarado por empleado, no verificado por WhatsApp"
            : "Cancelado"}
      </p>
      {m.status === "PREPARED" && (
        <>
          <a className="record-link" href={`/api/messages/${id}/open`} target="_blank" rel="noopener noreferrer">
            Abrir borrador en WhatsApp
          </a>
          <p>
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
      )}
      <Link className="record-link" href={`/clientes/${m.customerId}`}>
        Ficha, QR y recibos
      </Link>{" "}
      ·{" "}
      <Link className="record-link" href="/mensajes">
        Volver a mensajes
      </Link>
    </section>
  );
}
