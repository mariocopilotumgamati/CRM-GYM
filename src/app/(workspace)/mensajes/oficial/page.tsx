import { randomUUID } from "node:crypto";
import Link from "next/link";
import { Settings2 } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { whatsappConfig } from "@/services/official-messages";
import { Pill } from "@/components/status-pill";
import { formatCivilDate, formatDateTime } from "@/lib/format";
import { RecordForm } from "@/components/record-form";
const labels: Record<string, string> = {
  QUEUED: "En cola, no enviado",
  SENDING: "En proceso",
  SUBMITTED: "Aceptado por Meta, envío sin confirmar",
  SENT: "Enviado (webhook)",
  DELIVERED: "Entregado (webhook)",
  READ: "Leído (webhook)",
  FAILED: "Fallido",
  UNKNOWN: "Resultado desconocido: revisar antes de reenviar",
  CANCELLED: "Cancelado",
};
export default async function OfficialMessages() {
  const ctx = await requireRole(["ADMIN"]);
  let config;
  try {
    config = whatsappConfig(ctx.gym.slug);
  } catch {
    // Sin configuración de WhatsApp Business para este gimnasio: la página muestra el estado «no configurado».
  }
  const db = getDb();
  const messages = await db.officialMessage.findMany({
    where: { gymId: ctx.gym.id },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: { id: true, template: true, source: true, reminderDate: true, status: true, createdAt: true },
  });
  const customers = config
    ? await db.customer.findMany({
        where: { gymId: ctx.gym.id, isActive: true, communicationConsent: true, whatsapp: { not: "" } },
        select: { id: true, firstName: true, lastName: true, code: true },
        orderBy: { lastName: "asc" },
        take: 100,
      })
    : [];
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>WhatsApp Business oficial</h1>
          <p>
            {process.env.WHATSAPP_SEND_ENABLED === "true"
              ? "Procesamiento habilitado en la configuración del servidor."
              : "Envíos reales deshabilitados. Encolar no significa enviar."}
          </p>
        </div>
        <Pill tone={process.env.WHATSAPP_AUTOMATIC_REMINDERS_ENABLED === "true" ? "ok" : "neutral"}>
          Recordatorios automáticos{" "}
          {process.env.WHATSAPP_AUTOMATIC_REMINDERS_ENABLED === "true" ? "habilitados" : "deshabilitados"}
        </Pill>
      </div>
      <section className="card record-card">
        {config && customers.length ? (
          <RecordForm
            operation="official-message"
            hidden={{ requestKey: randomUUID() }}
            fields={[
              {
                name: "customerId",
                label: "Cliente con consentimiento (primeros 100)",
                options: customers.map((c) => ({ value: c.id, label: `${c.code} · ${c.firstName} ${c.lastName}` })),
              },
              {
                name: "templateKey",
                label: "Plantilla aprobada",
                options: config.templates
                  .filter((t) => !t.header)
                  .map((t) => ({
                    value: `${t.name}:${t.language}`,
                    label: `${t.name} (${t.language}, ${t.parameters} parámetros)`,
                  })),
              },
              {
                name: "parameters",
                label: "Parámetros: uno por línea; vacío si no requiere",
                type: "textarea",
                maxLength: 5000,
              },
            ]}
            submit="Encolar plantilla"
          />
        ) : (
          <EmptyState
            icon={Settings2}
            title="Falta configurar el envío oficial"
            hint="Se necesitan credenciales privadas, plantillas aprobadas y clientes con consentimiento. Consulta docs/operacion-final.md."
          >
            <Button asChild variant="outline">
              <Link href="/mensajes">Usar WhatsApp asistido</Link>
            </Button>
          </EmptyState>
        )}
        <h2>Últimos 50 trabajos</h2>
        {!messages.length && <p className="device-empty">Aún no hay trabajos en la cola.</p>}
        {messages.map((m) => (
          <p key={m.id} className="record-row">
            {m.source === "MEMBERSHIP_REMINDER"
              ? `Recordatorio de vencimiento (${m.reminderDate ? formatCivilDate(m.reminderDate) : "fecha pendiente"})`
              : m.template}{" "}
            · {labels[m.status]} · {formatDateTime(m.createdAt)}
          </p>
        ))}
      </section>
    </>
  );
}
