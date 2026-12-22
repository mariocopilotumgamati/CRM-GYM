import { randomUUID } from "node:crypto";
import { formatCivilDate, formatDateTime, formatPhone, formatDate, formatMoney } from "@/lib/format";
import { Fold } from "@/components/fold";
import { Pencil, Phone } from "lucide-react";
import { EditPanel } from "@/components/edit-panel";
import { Prisma } from "@/generated/prisma/client";
import { buttonVariants } from "@/components/ui/button";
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
  // Todas las lecturas dependen solo del socio y del gimnasio: se piden a la vez (antes eran 9 consultas en fila).
  const [
    customer,
    plans,
    planPromotions,
    photo,
    portalAccount,
    stateEvents,
    share,
    activity,
    visits,
    payments,
    recentVisits,
  ] = await Promise.all([
    db.customer.findFirst({
      where: { id, gymId: ctx.gym.id },
      include: { memberships: { orderBy: { startDate: "desc" }, include: { promotion: { select: { name: true } } } } },
    }),
    db.membershipPlan.findMany({ where: { gymId: ctx.gym.id, isActive: true }, orderBy: { name: "asc" } }),
    getAvailablePromotions(ctx, "plan"),
    db.customerPhoto.findFirst({
      where: { customerId: id, gymId: ctx.gym.id },
      select: { id: true, updatedAt: true },
    }),
    db.memberPortalAccount.findUnique({
      where: { customerId_gymId: { customerId: id, gymId: ctx.gym.id } },
      select: { isActive: true, mustChangePassword: true },
    }),
    db.membershipStateEvent.findMany({
      where: { gymId: ctx.gym.id, membership: { customerId: id } },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: { id: true, operation: true, reason: true, createdAt: true, actor: { select: { name: true } } },
    }),
    qrShareState(ctx, id),
    customerTimeline(ctx, id),
    db.attendance.findMany({
      where: { gymId: ctx.gym.id, customerId: id },
      orderBy: { createdAt: "desc" },
      take: 30,
      include: { actor: { select: { name: true } } },
    }),
    db.payment.findMany({
      where: {
        gymId: ctx.gym.id,
        membership: { customerId: id },
        ...(ctx.user.role === "STAFF" ? { recordedById: ctx.user.id } : {}),
      },
      select: { id: true, amount: true, status: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    db.attendance.count({
      where: {
        gymId: ctx.gym.id,
        customerId: id,
        createdAt: { gte: new Date(Date.parse(todayGuatemala()) - 30 * 86400000) },
      },
    }),
  ]);
  if (!customer) notFound();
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
  const latest = customer.memberships
    .filter((m) => ["PENDING", "ACTIVE", "FROZEN"].includes(m.status))
    .sort((a, b) => b.endDate.getTime() - a.endDate.getTime())[0];
  const next = latest ? new Date(latest.endDate.getTime() + 86400000).toISOString().slice(0, 10) : todayGuatemala();
  const today = todayGuatemala();
  const endISO = latest ? latest.endDate.toISOString().slice(0, 10) : null;
  const daysLeft = endISO ? Math.round((Date.parse(endISO) - Date.parse(today)) / 86400000) : null;
  const latestState = latest ? effectiveStatus(latest.status, latest.endDate) : null;
  const confirmedPaid = payments
    .filter((p) => p.status === "CONFIRMED")
    .reduce((sum, p) => sum.plus(p.amount), new Prisma.Decimal(0));
  return (
    <>
      <section className="card cust-hero">
        <div className="cust-id">
          {photo ? (
            <Image
              unoptimized
              src={`/api/customers/${id}/photo?v=${photo.updatedAt.getTime()}`}
              width={72}
              height={72}
              className="cust-avatar"
              alt="Foto del cliente"
            />
          ) : (
            <span className="cust-avatar cust-avatar-initial" aria-hidden="true">
              {customer.firstName.slice(0, 1)}
              {customer.lastName.slice(0, 1)}
            </span>
          )}
          <div>
            <h1>
              {customer.firstName} {customer.lastName}
            </h1>
            <p>
              <span className="code-chip">{customer.code}</span>
              {customer.phone && <span>{formatPhone(customer.phone)}</span>}
              {!customer.isActive && <span>Archivado</span>}
            </p>
          </div>
        </div>
        <div className="cust-membership">
          <span className="cust-label">Membresía</span>
          {latest && latestState ? (
            <>
              <strong>{latest.planName}</strong>
              <span>
                <StatusPill status={latestState} label={membershipLabels[latestState]} />{" "}
                {endISO && `hasta ${formatCivilDate(endISO)}`}
                {daysLeft !== null && daysLeft >= 0 && latestState === "ACTIVE"
                  ? ` · ${daysLeft} día${daysLeft === 1 ? "" : "s"}`
                  : ""}
              </span>
            </>
          ) : (
            <>
              <strong>Sin membresía vigente</strong>
              <span>Renueva para que pueda ingresar.</span>
            </>
          )}
        </div>
        {customer.isActive && (
          <div className="cust-actions">
            <Link className={buttonVariants()} href={`/clientes/nuevo?customer=${id}`}>
              Renovar y cobrar
            </Link>
            <EditPanel
              label="Solicitud sin cobro"
              title="Solicitar membresía o renovación"
              description="La solicitud queda pendiente de pago; solo un cobro confirmado activa la membresía."
            >
              {plans.length ? (
                <MembershipRequestForm
                  customerId={id}
                  requestKey={randomUUID()}
                  startDate={next > todayGuatemala() ? next : todayGuatemala()}
                  plans={serializedPlans}
                  promotions={serializedPromotions}
                />
              ) : (
                <p className="info-note">El administrador debe crear un plan activo en Membresías → Planes.</p>
              )}
            </EditPanel>
            {customer.phone && (
              <a className={buttonVariants({ variant: "outline" })} href={`tel:${customer.phone.replace(/\D/g, "")}`}>
                <Phone size={16} aria-hidden="true" /> Llamar
              </a>
            )}
          </div>
        )}
        <dl className="cust-stats">
          <div>
            <dt>Visitas 30 días</dt>
            <dd>{recentVisits}</dd>
          </div>
          <div>
            <dt>{ctx.user.role === "ADMIN" ? "Pagado (recientes)" : "Cobrado por ti"}</dt>
            <dd>{formatMoney(confirmedPaid)}</dd>
          </div>
          <div>
            <dt>Cliente desde</dt>
            <dd>{formatCivilDate(customer.createdAt)}</dd>
          </div>
        </dl>
      </section>
      <div className="cust-board">
        <div className="cust-col">
          <Fold title="Historial" hint="Membresías, visitas y actividad">
            <div className="card record-card">
              <h2>Historial de membresías</h2>
              <DataTable label="Historial de membresías" stack>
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
                      <td data-label="Plan">
                        {m.planName}
                        {m.promotion && <small className="record-help">Promoción: {m.promotion.name}</small>}
                      </td>
                      <td data-label="Inicio">{formatCivilDate(m.startDate)}</td>
                      <td data-label="Último día">{formatCivilDate(m.endDate)}</td>
                      <td data-label="Precio">{formatMoney(m.appliedPrice)}</td>
                      <td data-label="Estado">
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

            <section className="card record-card">
              <h2>Últimas visitas</h2>
              <DataTable label="Últimas visitas" stack>
                <thead>
                  <tr>
                    <th>Fecha y hora</th>
                    <th>Registró</th>
                    <th>Ingreso</th>
                  </tr>
                </thead>
                <tbody>
                  {visits.slice(0, 8).map((v) => (
                    <tr key={v.id}>
                      <td data-label="Fecha y hora">{formatDateTime(v.createdAt)}</td>
                      <td data-label="Registró">{v.actor.name}</td>
                      <td data-label="Ingreso">{v.isException ? `Excepción: ${v.reason}` : "Membresía vigente"}</td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
              {!visits.length && <p className="record-help">Sin visitas autorizadas registradas.</p>}
            </section>

            <section className="card record-card">
              <h2>Actividad</h2>
              <Timeline events={activity} />
            </section>
          </Fold>
          <Fold title="Datos del cliente" hint="Contacto, emergencia y consentimiento">
            {customer.isActive ? (
              <div className="card record-card">
                <div className="card-head-row">
                  <h2>Datos del cliente</h2>
                  <EditPanel
                    key={`${id}-${customer.version}`}
                    label="Editar"
                    title="Editar datos del cliente"
                    icon={<Pencil size={14} aria-hidden="true" />}
                  >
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
                  </EditPanel>
                </div>
                <dl className="data-list">
                  <div>
                    <dt>Teléfono</dt>
                    <dd>{customer.phone ? formatPhone(customer.phone) : "—"}</dd>
                  </div>
                  <div>
                    <dt>WhatsApp</dt>
                    <dd>{customer.whatsapp ? formatPhone(customer.whatsapp) : "—"}</dd>
                  </div>
                  <div>
                    <dt>Nacimiento</dt>
                    <dd>{customer.birthDate ? formatCivilDate(customer.birthDate) : "—"}</dd>
                  </div>
                  <div>
                    <dt>Emergencia</dt>
                    <dd>
                      {customer.emergencyContactName
                        ? `${customer.emergencyContactName}${customer.emergencyContactPhone ? ` · ${formatPhone(customer.emergencyContactPhone)}` : ""}`
                        : "—"}
                    </dd>
                  </div>
                  <div>
                    <dt>Mensajes por WhatsApp</dt>
                    <dd>{customer.communicationConsent ? "Autorizados" : "Sin autorización"}</dd>
                  </div>
                </dl>
              </div>
            ) : (
              <p className="record-help">Cliente archivado. Su historial se conserva.</p>
            )}
          </Fold>
          <Fold title="Observaciones y foto" hint="Notas y foto privada">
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
                    { name: "photo", label: "Foto PNG, JPG o WebP (máximo 2 MB)", type: "file" },
                    { name: "remove", label: "Eliminar foto actual", type: "checkbox" },
                  ]}
                  submit="Guardar foto"
                />
              )}
            </section>
          </Fold>
        </div>
        <div className="cust-col">
          <Fold title="Credencial y pagos" hint="QR, tarjeta, WhatsApp y cobros">
            {customer.isActive &&
              (share.ready ? (
                <QrWhatsappShare
                  customerId={id}
                  name={share.name}
                  gym={ctx.gym.name}
                  phone={share.phone}
                  qrVersion={share.qrVersion}
                  validUntil={share.validUntil}
                  planName={share.planName}
                  defaultKind={share.defaultKind}
                />
              ) : (
                <section className="card record-card" id="whatsapp">
                  <h2>Enviar QR por WhatsApp</h2>
                  <p className="record-help">
                    Para enviarlo hacen falta: consentimiento de comunicación, un número de WhatsApp válido y un QR
                    emitido (falta: {share.missing.join(", ")}). Edítalo en «Datos del cliente».
                  </p>
                </section>
              ))}

            {customer.isActive && (
              <QrCard
                id={id}
                version={customer.qrVersion}
                available={!!customer.qrToken}
                admin={ctx.user.role === "ADMIN"}
              />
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

            <details className="card record-card cust-message">
              <summary>
                <strong>Mensaje personalizado</strong>
                <small>Escribe un mensaje libre por WhatsApp</small>
              </summary>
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
            </details>

            <section className="card record-card">
              <h2>{ctx.user.role === "ADMIN" ? "Pagos recientes" : "Mis cobros recientes de este cliente"}</h2>
              <ul className="cust-payments">
                {payments.slice(0, 6).map((p) => (
                  <li key={p.id}>
                    <Link href={`/pagos/${p.id}`}>
                      <strong>{formatMoney(p.amount)}</strong>
                      <span>{formatDate(p.createdAt)}</span>
                      <StatusPill
                        status={p.status}
                        label={{ CONFIRMED: "Confirmado", PENDING: "Pendiente", REJECTED: "Rechazado" }[p.status]}
                      />
                    </Link>
                  </li>
                ))}
              </ul>
              {!payments.length && <p className="record-help">Sin pagos para mostrar.</p>}
              <Link className="record-link" href="/pagos">
                Gestionar cobros
              </Link>
            </section>
          </Fold>
        </div>
      </div>
      <details className="card cust-admin">
        <summary>Administración de la ficha</summary>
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
                    fields={[
                      { name: "reason", label: "Motivo (mínimo 10 caracteres)", required: true, maxLength: 500 },
                    ]}
                    submit={m.status === "FROZEN" ? "Reanudar membresía" : "Congelar membresía"}
                  />
                </details>
              ))}
            {stateEvents.map((e) => (
              <p key={e.id}>
                {e.operation === "FREEZE" ? "Congelación" : "Reanudación"} · {e.actor.name} ·{" "}
                {formatDateTime(e.createdAt)} · {e.reason}
              </p>
            ))}
          </section>
        )}

        {ctx.user.role === "ADMIN" && customer.isActive && (
          <div className="card record-card">
            <h2>Archivar cliente</h2>
            <p className="record-help">Conserva su historial e impide nuevas solicitudes.</p>
            <RecordForm
              operation="archive"
              fields={[]}
              hidden={{ id, version: String(customer.version) }}
              submit="Archivar cliente"
              confirm={{
                title: "¿Archivar este socio?",
                body: "Se conserva su historial, pero no podrá recibir nuevas solicitudes ni ingresar.",
              }}
            />
          </div>
        )}
      </details>
    </>
  );
}
