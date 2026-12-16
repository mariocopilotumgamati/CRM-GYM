import { randomUUID } from "node:crypto";
import type { AuthContext } from "@/lib/auth/types";
import { getDb } from "@/lib/db";
import { qrBlocking, qrMessageLabels, qrWelcomeConfig } from "@/services/whatsapp-qr";
import { RecordForm } from "./record-form";

export async function QrWhatsappStatus({ ctx, customerId }: { ctx: AuthContext; customerId: string }) {
  const db = getDb();
  const customer = await db.customer.findFirst({
    where: { id: customerId, gymId: ctx.gym.id },
    select: { isActive: true, communicationConsent: true, whatsapp: true, qrToken: true, qrVersion: true },
  });
  if (!customer) return null;
  const latest = await db.officialMessage.findFirst({
    where: { gymId: ctx.gym.id, customerId, source: "QR_WELCOME" },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true, template: true, status: true, attempts: true, nextAttemptAt: true },
  });
  let configured = false;
  try {
    qrWelcomeConfig(ctx.gym.slug);
    configured = true;
  } catch {
    /* Manual fallback is always available. */
  }
  let reentry = "";
  try {
    reentry = qrWelcomeConfig(ctx.gym.slug, "qrReentry").message.template;
  } catch {
    /* Optional until configured. */
  }
  const eligible = customer.isActive && customer.communicationConsent && customer.whatsapp && customer.qrToken;
  const blocked = latest && qrBlocking(ctx.gym.slug).includes(latest.status);
  // Sin envío automático configurado ni historial, este bloque solo añadía ruido: el envío asistido está arriba.
  if (!configured && !latest) return null;
  return (
    <section className="card record-card">
      <h2>QR por WhatsApp</h2>
      <p>
        {latest
          ? (qrMessageLabels[latest.status]?.replace("Meta", "el proveedor") ?? "Estado pendiente de revisión")
          : "Sin envío automático en cola."}
      </p>
      {latest && <p>Mensaje: {latest.template === reentry ? "reingreso" : "bienvenida"}.</p>}
      {!latest && <p>Sale al confirmarse el primer pago o al volver después de vencer.</p>}
      {latest && (
        <p>
          Intentos: {latest.attempts} de 3.
          {latest.nextAttemptAt &&
            ` Próximo intento desde ${latest.nextAttemptAt.toLocaleString("es-GT", { timeZone: "America/Guatemala" })}.`}
        </p>
      )}
      {process.env.WHATSAPP_SEND_ENABLED !== "true" && <p>Envíos deshabilitados: la cola no contacta a WhatsApp.</p>}
      {!configured && <p>Falta configurar la plantilla de bienvenida; utiliza el flujo manual.</p>}
      {eligible && configured && !blocked && (
        <RecordForm
          operation="qr-whatsapp"
          hidden={{
            customerId,
            qrVersion: String(customer.qrVersion),
            previousId: latest?.id ?? "",
            requestKey: randomUUID(),
          }}
          fields={[]}
          submit="Reenviar QR"
        >
          <p>Encola la bienvenida con tu QR actual; encolar no confirma envío.</p>
        </RecordForm>
      )}
      <p>
        Envío manual: descarga el QR y adjúntalo al mensaje. Si el resultado es incierto, revisa antes en Meta para no
        duplicar.
      </p>
    </section>
  );
}
