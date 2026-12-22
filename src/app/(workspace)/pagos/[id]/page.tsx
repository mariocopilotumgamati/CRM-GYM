import { formatDateTime, formatMoney } from "@/lib/format";
import { CompensationPanel } from "@/components/compensation-panel";
import { ArrowLeft, Download } from "lucide-react";
import { StatusPill } from "@/components/status-pill";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { PaymentDecision } from "@/components/payment-form";
import { PrintButton } from "@/components/print-button";
import { QrWhatsappShare } from "@/components/qr-whatsapp-share";
import { qrShareState } from "@/services/qr-share";
export default async function PaymentDetail({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireSession();
  const { id } = await params;
  const p = await getDb().payment.findFirst({
    where: { id, gymId: ctx.gym.id, ...(ctx.user.role === "STAFF" ? { recordedById: ctx.user.id } : {}) },
    include: {
      membership: { include: { customer: true } },
      recordedBy: { select: { name: true } },
      decidedBy: { select: { name: true } },
      evidence: { select: { id: true } },
    },
  });
  if (!p) notFound();
  const share = p.status === "CONFIRMED" ? await qrShareState(ctx, p.membership.customerId) : null;
  return (
    <>
      <div className="page-heading no-print">
        <div>
          <h1>Detalle del pago</h1>
          <p>
            <StatusPill
              status={p.status}
              label={{ CONFIRMED: "Confirmado", PENDING: "Pendiente de aprobación", REJECTED: "Rechazado" }[p.status]}
            />
          </p>
        </div>
      </div>
      {share?.ready && (
        <div className="no-print">
          <QrWhatsappShare
            customerId={share.customerId}
            name={share.name}
            gym={ctx.gym.name}
            phone={share.phone}
            qrVersion={share.qrVersion}
            validUntil={share.validUntil}
            planName={share.planName}
            defaultKind={share.defaultKind}
          />
        </div>
      )}
      <article className="card record-card receipt">
        <h2>{p.status === "CONFIRMED" ? "Recibo interno" : "Registro de pago"}</h2>
        <p>{ctx.gym.name}</p>
        <p className="record-help">
          {p.status === "CONFIRMED" ? `Recibo ${p.id}` : `Registro ${p.id}`} · No es factura fiscal FEL.
        </p>
        <dl className="settings-details">
          <div>
            <dt>Cliente</dt>
            <dd>
              {p.membership.customer.firstName} {p.membership.customer.lastName}
            </dd>
          </div>
          <div>
            <dt>Plan</dt>
            <dd>{p.membership.planName}</dd>
          </div>
          <div>
            <dt>Importe</dt>
            <dd>
              <strong className="money">{formatMoney(p.amount)}</strong>
            </dd>
          </div>
          <div>
            <dt>Método</dt>
            <dd>{p.method === "CASH" ? "Efectivo" : "Transferencia"}</dd>
          </div>
          <div>
            <dt>Registrado por</dt>
            <dd>{p.recordedBy.name}</dd>
          </div>
          <div>
            <dt>Registro</dt>
            <dd>{formatDateTime(p.createdAt)}</dd>
          </div>
          {p.reference && (
            <div>
              <dt>Referencia</dt>
              <dd>{p.reference}</dd>
            </div>
          )}
          {p.decidedAt && (
            <div>
              <dt>Decisión</dt>
              <dd>
                {p.decidedBy?.name} · {formatDateTime(p.decidedAt)}
              </dd>
            </div>
          )}
          {p.rejectionReason && (
            <div>
              <dt>Motivo del rechazo</dt>
              <dd>{p.rejectionReason}</dd>
            </div>
          )}
        </dl>
        {p.status === "CONFIRMED" ? (
          <>
            <p>Pago confirmado. Conserva este recibo interno.</p>
            <div className="qr-actions no-print">
              <PrintButton />
              <a className="record-link" href={`/api/payments/${id}/receipt`}>
                <Download size={14} aria-hidden="true" /> Descargar recibo
              </a>
            </div>
          </>
        ) : (
          <p className="record-help">Este registro no acredita un ingreso confirmado y no activa la membresía.</p>
        )}
        <CompensationPanel source="MEMBERSHIP" sourceId={id} />
      </article>
      {p.evidence && (
        <p className="record-help no-print">
          <a className="record-link" href={`/api/payments/${id}/evidence`}>
            Descargar comprobante privado
          </a>
        </p>
      )}
      {p.status === "PENDING" && ctx.user.role === "ADMIN" && (
        <section className="card record-card no-print">
          <h2>Revisión administrativa</h2>
          <p className="record-help">
            Verifica el dinero recibido en el banco antes de aprobar. La fotografía es solo evidencia presentada.
          </p>
          <PaymentDecision id={id} />
        </section>
      )}
      <Link className="record-link no-print back-link" href="/pagos">
        <ArrowLeft size={14} aria-hidden="true" /> Volver a pagos
      </Link>
    </>
  );
}
