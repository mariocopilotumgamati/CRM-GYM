import { randomUUID } from "node:crypto";
import { formatCivilDate } from "@/lib/format";
import { StatusPill } from "@/components/status-pill";
import Image from "next/image";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { RecordForm } from "@/components/record-form";
import { QrCard } from "@/components/qr-card";
import { QrWhatsappStatus } from "@/components/qr-whatsapp-status";
import { CardCredentialCard } from "@/components/card-credential-card";
import { legacyModulesEnabled } from "@/lib/features";
import { MemberPortalAccountCard } from "@/components/member-portal-account-card";
import { InlineEdit } from "@/components/inline-edit";
import { RichText } from "@/components/rich-text";
import Link from "next/link";
import { customerFields } from "@/components/customer-fields";
import { effectiveStatus, membershipLabels, todayGuatemala } from "@/lib/membership-rules";
import { getAvailablePromotions } from "@/services/promotions";
import { MembershipRequestForm } from "@/components/membership-request-form";
import { QrWhatsappShare } from "@/components/qr-whatsapp-share";
import { qrShareState } from "@/services/qr-share";
import { Timeline } from "@/components/timeline";
import { customerTimeline } from "@/services/customer-timeline";
import { DataTable } from "@/components/data-table";
export default async function CustomerProfile({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireSession();
  const { id } = await params;
  const db = getDb();
  const customer = await db.customer.findFirst({
    where: { id, gymId: ctx.gym.id },
    include: { memberships: { orderBy: { startDate: "desc" }, include: { promotion: { select: { name: true } } } } },
  });
  if (!customer) notFound();
  const [plans, planPromotions] = await Promise.all([
    db.membershipPlan.findMany({ where: { gymId: ctx.gym.id, isActive: true }, orderBy: { name: "asc" } }),
    getAvailablePromotions(ctx, "plan"),
  ]);
  const serializedPlans = plans.map((plan) => ({
    id: plan.id,
    name: plan.name,
    durationDays: plan.durationDays,
    price: plan.price.toFixed(2),
  }));
  const serializedPromotions = planPromotions.map((promotion) => ({
    id: promotion.id,
    name: promotion.name,
    kind: promotion.kind,
    value: promotion.value,
    startsAt: promotion.startsAt.toISOString(),
    endsAt: promotion.endsAt.toISOString(),
    isActive: promotion.isActive,
    items: promotion.items,
  }));
  const photo = await db.customerPhoto.findFirst({
    where: { customerId: id, gymId: ctx.gym.id },
    select: { id: true, updatedAt: true },
  });
  const portalAccount = await db.memberPortalAccount.findUnique({
    where: { customerId_gymId: { customerId: id, gymId: ctx.gym.id } },
    select: { isActive: true, mustChangePassword: true },
  });
  const stateEvents = await db.membershipStateEvent.findMany({
    where: { gymId: ctx.gym.id, membership: { customerId: id } },
    orderBy: { createdAt: "desc" },
    take: 30,
    select: { id: true, operation: true, reason: true, createdAt: true, actor: { select: { name: true } } },
  });
  const latest = customer.memberships
    .filter((m) => ["PENDING", "ACTIVE", "FROZEN"].includes(m.status))
    .sort((a, b) => b.endDate.getTime() - a.endDate.getTime())[0];
  const next = latest ? new Date(latest.endDate.getTime() + 86400000).toISOString().slice(0, 10) : todayGuatemala();
  const share = await qrShareState(ctx, id);
  const activity = await customerTimeline(ctx, id);
  const visits = await db.attendance.findMany({
    where: { gymId: ctx.gym.id, customerId: id },
    orderBy: { createdAt: "desc" },
    take: 30,
    include: { actor: { select: { name: true } } },
  });
  const payments = await db.payment.findMany({
    where: {
      gymId: ctx.gym.id,
      membership: { customerId: id },
      ...(ctx.user.role === "STAFF" ? { recordedById: ctx.user.id } : {}),
    },
    select: { id: true, amount: true, status: true, createdAt: true },
    orderBy: { createdAt: "desc" },
    take: 30,
  });
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>
            {customer.firstName} {customer.lastName}
          </h1>
          <p>
            <span className="code-chip">{customer.code}</span> · {customer.isActive ? "Activo" : "Archivado"} · Registro{" "}
            {customer.createdAt.toLocaleDateString("es-GT", { timeZone: "America/Guatemala" })}
          </p>
        </div>
      </div>
      {customer.isActive && (
        <section className="card record-card">
          <h2>Observaciones</h2>
          <InlineEdit
            operation="customer"
            name="notes"
            label="notas del cliente"
            value={customer.notes}
            multiline
            maxLength={2000}
            hidden={{
              id,
              version: String(customer.version),
              firstName: customer.firstName,
              middleName: customer.middleName,
              lastName: customer.lastName,
              secondLastName: customer.secondLastName,
              phone: customer.phone,
              whatsapp: customer.whatsapp,
              birthDate: customer.birthDate?.toISOString().slice(0, 10) ?? "",
              emergencyContactName: customer.emergencyContactName,
              emergencyContactPhone: customer.emergencyContactPhone,
              ...(customer.communicationConsent ? { communicationConsent: "on" } : {}),
            }}
          >
            {customer.notes.trim() ? (
              <RichText>{customer.notes}</RichText>
            ) : (
              <span className="record-help">Sin observaciones. Admite Markdown.</span>
            )}
          </InlineEdit>
        </section>
      )}
      <section className="card record-card">
        <h2>Foto privada</h2>
        {photo ? (
          <Image
            unoptimized
            src={`/api/customers/${id}/photo?v=${photo.updatedAt.getTime()}`}
            width={160}
            height={160}
            style={{ objectFit: "contain" }}
            alt="Foto del cliente"
          />
        ) : (
          <p>Sin foto.</p>
        )}
        {customer.isActive && (
          <RecordForm
            operation="customer-photo"
            hidden={{ id, version: String(customer.version) }}
            fields={[
              { name: "photo", label: "Foto PNG o JPEG (máximo 2 MB)", type: "file" },
              { name: "remove", label: "Eliminar foto actual", type: "checkbox" },
            ]}
            submit="Guardar foto"
          />
        )}
      </section>
      {ctx.user.role === "ADMIN" && customer.isActive && (
        <section className="card record-card">
          <h2>Congelar o reanudar membresía</h2>
          <p>
            Congelar bloquea acceso; no extiende fechas ni modifica cobros. Reanudar una membresía vencida conserva su
            vencimiento.
          </p>
          {customer.memberships
            .filter((m) => ["ACTIVE", "FROZEN"].includes(m.status))
            .map((m) => (
              <details key={m.id}>
                <summary>
                  {m.planName} · {membershipLabels[m.status]}
                </summary>
                <RecordForm
                  operation="membership-state"
                  hidden={{
                    id: m.id,
                    version: String(m.stateVersion),
                    stateOperation: m.status === "FROZEN" ? "RESUME" : "FREEZE",
                    requestKey: randomUUID(),
                  }}
                  fields={[{ name: "reason", label: "Motivo (mínimo 10 caracteres)", required: true, maxLength: 500 }]}
                  submit={m.status === "FROZEN" ? "Reanudar membresía" : "Congelar membresía"}
                />
              </details>
            ))}
          {stateEvents.map((e) => (
            <p key={e.id}>
              {e.operation === "FREEZE" ? "Congelación" : "Reanudación"} · {e.actor.name} ·{" "}
              {e.createdAt.toLocaleString("es-GT", { timeZone: "America/Guatemala" })} · {e.reason}
            </p>
          ))}
        </section>
      )}
      {customer.isActive ? (
        <div className="card record-card">
          <h2>Datos del cliente</h2>
          <RecordForm
            operation="customer"
            hidden={{ id, version: String(customer.version) }}
            fields={customerFields({
              firstName: customer.firstName,
              middleName: customer.middleName,
              lastName: customer.lastName,
              secondLastName: customer.secondLastName,
              phone: customer.phone,
              whatsapp: customer.whatsapp,
              notes: customer.notes,
              emergencyContactName: customer.emergencyContactName,
              emergencyContactPhone: customer.emergencyContactPhone,
              communicationConsent: customer.communicationConsent,
              birthDate: customer.birthDate?.toISOString().slice(0, 10) ?? "",
            })}
          />
        </div>
      ) : (
        <p className="record-help">Cliente archivado. Su historial se conserva.</p>
      )}
      {customer.isActive &&
        (share.ready ? (
          <QrWhatsappShare
            customerId={id}
            name={share.name}
            gym={ctx.gym.name}
            phone={share.phone}
            qrVersion={share.qrVersion}
            validUntil={share.validUntil}
            defaultKind={share.defaultKind}
          />
        ) : (
          <section className="card record-card" id="whatsapp">
            <h2>Enviar QR por WhatsApp</h2>
            <p className="record-help">
              Para enviarlo hacen falta: consentimiento de comunicación, un número de WhatsApp válido y un QR emitido
              (falta: {share.missing.join(", ")}). Edítalo en «Datos del cliente».
            </p>
          </section>
        ))}
      <section className="card record-card">
        <h2>Preparar WhatsApp</h2>
        {customer.isActive && customer.communicationConsent && customer.whatsapp ? (
          <RecordForm
            operation="message"
            hidden={{ customerId: id, requestKey: randomUUID() }}
            fields={[
              {
                name: "body",
                label: "Mensaje para revisar",
                type: "textarea",
                value: `Hola ${customer.firstName}, te saludamos de ${ctx.gym.name}.`,
                maxLength: 1000,
                required: true,
              },
            ]}
            submit="Preparar mensaje"
          />
        ) : (
          <p>Se requiere cliente activo, consentimiento y número WhatsApp registrado.</p>
        )}
        <Link className="record-link" href="/mensajes">
          Historial de preparaciones
        </Link>
      </section>
      {customer.isActive && (
        <QrCard id={id} version={customer.qrVersion} available={!!customer.qrToken} admin={ctx.user.role === "ADMIN"} />
      )}
      <QrWhatsappStatus ctx={ctx} customerId={id} />
      {customer.isActive && (
        <CardCredentialCard
          id={id}
          version={customer.cardVersion}
          available={!!customer.cardTokenHash}
          admin={ctx.user.role === "ADMIN"}
        />
      )}
      {legacyModulesEnabled() && (
        <MemberPortalAccountCard customerId={id} available={customer.isActive} account={portalAccount} />
      )}
      <section className="card record-card">
        <h2>{ctx.user.role === "ADMIN" ? "Últimos 30 pagos" : "Mis últimos 30 cobros de este cliente"}</h2>
        {payments.map((p) => (
          <p key={p.id} className="record-help">
            <Link className="record-link" href={`/pagos/${p.id}`}>
              Q {p.amount.toFixed(2)} ·{" "}
              {{ CONFIRMED: "Confirmado", PENDING: "Pendiente", REJECTED: "Rechazado" }[p.status]}
            </Link>{" "}
            · {p.createdAt.toLocaleDateString("es-GT", { timeZone: "America/Guatemala" })}
          </p>
        ))}
        {!payments.length && <p className="record-help">Sin pagos para mostrar.</p>}
        <Link className="record-link" href="/pagos">
          Gestionar cobros
        </Link>
      </section>
      <section className="card record-card">
        <h2>Actividad</h2>
        <Timeline events={activity} />
      </section>
      <div className="card record-card">
        <h2>Historial de membresías</h2>
        <DataTable label="Historial de membresías">
          <thead>
            <tr>
              <th>Plan</th>
              <th>Inicio</th>
              <th>Último día</th>
              <th>Precio GTQ</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            {customer.memberships.map((m) => (
              <tr key={m.id}>
                <td>
                  {m.planName}
                  {m.promotion && <small className="record-help">Promoción: {m.promotion.name}</small>}
                </td>
                <td>{formatCivilDate(m.startDate)}</td>
                <td>{formatCivilDate(m.endDate)}</td>
                <td>Q {m.appliedPrice.toFixed(2)}</td>
                <td>
                  <StatusPill
                    status={effectiveStatus(m.status, m.endDate)}
                    label={membershipLabels[effectiveStatus(m.status, m.endDate)]}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable>
        {!customer.memberships.length && <p className="record-help">Todavía no hay membresías registradas.</p>}
      </div>
      {customer.isActive && (
        <div className="card record-card">
          <h2>Solicitar membresía o renovación</h2>
          <p>
            <Link className="record-link" href={`/clientes/nuevo?customer=${id}`}>
              Renovar y cobrar en una sola pantalla
            </Link>
          </p>
          <p className="record-help">
            La solicitud queda pendiente de pago; solo un cobro confirmado activa la membresía.
          </p>
          {plans.length ? (
            <MembershipRequestForm
              customerId={id}
              requestKey={randomUUID()}
              startDate={next > todayGuatemala() ? next : todayGuatemala()}
              plans={serializedPlans}
              promotions={serializedPromotions}
            />
          ) : (
            <p>El administrador debe crear un plan activo en Membresías → Planes.</p>
          )}
        </div>
      )}
      <section className="card record-card">
        <h2>Últimas 30 visitas</h2>
        <DataTable label="Últimas 30 visitas">
          <thead>
            <tr>
              <th>Fecha y hora</th>
              <th>Registró</th>
              <th>Ingreso</th>
            </tr>
          </thead>
          <tbody>
            {visits.map((v) => (
              <tr key={v.id}>
                <td>{v.createdAt.toLocaleString("es-GT", { timeZone: "America/Guatemala" })}</td>
                <td>{v.actor.name}</td>
                <td>{v.isException ? `Excepción: ${v.reason}` : "Membresía vigente"}</td>
              </tr>
            ))}
          </tbody>
        </DataTable>
        {!visits.length && <p className="record-help">Sin visitas autorizadas registradas.</p>}
      </section>
      {ctx.user.role === "ADMIN" && customer.isActive && (
        <div className="card record-card">
          <h2>Archivar cliente</h2>
          <p className="record-help">Conserva su historial e impide nuevas solicitudes.</p>
          <RecordForm
            operation="archive"
            fields={[]}
            hidden={{ id, version: String(customer.version) }}
            submit="Archivar cliente"
          />
        </div>
      )}
    </>
  );
}
