import { formatDateTime, formatMoney } from "@/lib/format";
import { CompensationPanel } from "@/components/compensation-panel";
import { ArrowLeft, Download } from "lucide-react";
import { StatusPill } from "@/components/status-pill";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { RecordForm } from "@/components/record-form";
import { PrintButton } from "@/components/print-button";
export default async function SaleDetail({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireSession();
  const { id } = await params;
  const sale = await getDb().sale.findFirst({
    where: { id, gymId: ctx.gym.id, ...(ctx.user.role === "STAFF" ? { actorId: ctx.user.id } : {}) },
    include: {
      items: true,
      promotion: { select: { name: true } },
      payment: { select: { id: true, status: true, method: true, reference: true, rejectionReason: true } },
      actor: { select: { name: true } },
    },
  });
  if (!sale) notFound();
  return (
    <>
      <article className="card record-card receipt">
        <h1>
          {sale.payment?.status === "CONFIRMED" ? "Recibo de venta" : "Solicitud de venta"}{" "}
          <StatusPill
            status={sale.payment?.status ?? "REJECTED"}
            label={
              sale.payment?.status === "CONFIRMED"
                ? "Confirmada"
                : sale.payment?.status === "PENDING"
                  ? "Pendiente"
                  : "Rechazada"
            }
          />
        </h1>
        <p>
          {ctx.gym.name} · {sale.id}
        </p>
        <p>No es factura fiscal FEL.</p>
        <p>
          {formatDateTime(sale.createdAt)} · {sale.actor.name}
        </p>
        <dl className="settings-details">
          {sale.items.map((i) => (
            <div key={i.id}>
              <dt>
                {i.name} × {i.quantity}
              </dt>
              <dd>
                {formatMoney(i.price)} c/u aplicado
                {i.basePrice.greaterThan(i.price) ? ` (lista ${formatMoney(i.basePrice)})` : ""} ·{" "}
                {formatMoney(i.price.mul(i.quantity))}
              </dd>
            </div>
          ))}
        </dl>
        {sale.discountAmount.greaterThan(0) && (
          <p>
            Promoción: {sale.promotion?.name ?? "Oferta aplicada"} · descuento {formatMoney(sale.discountAmount)}
          </p>
        )}
        <h2 className="receipt-total">Total {formatMoney(sale.total)}</h2>
        <p>
          {sale.payment?.method === "TRANSFER" ? "Transferencia" : "Efectivo"} ·{" "}
          {sale.payment?.status === "CONFIRMED"
            ? "Confirmada"
            : sale.payment?.status === "PENDING"
              ? "Pendiente: unidades reservadas, no entregar"
              : "Rechazada: reserva liberada"}
        </p>
        {sale.payment?.rejectionReason && <p>Motivo: {sale.payment.rejectionReason}</p>}
        {sale.payment?.method === "TRANSFER" && (
          <p>
            Referencia: {sale.payment.reference} ·{" "}
            <a className="record-link" href={`/api/sales/${sale.id}/evidence`}>
              <Download size={14} aria-hidden="true" /> Descargar comprobante privado
            </a>
          </p>
        )}
        {sale.payment?.status === "CONFIRMED" && (
          <div className="no-print">
            <PrintButton />
          </div>
        )}
        {ctx.user.role === "ADMIN" && sale.payment?.status === "PENDING" && (
          <div className="no-print">
            <RecordForm
              operation="sale-decision"
              hidden={{ id: sale.id, decision: "CONFIRMED" }}
              fields={[]}
              submit="Aprobar transferencia"
            />
            <RecordForm
              operation="sale-decision"
              hidden={{ id: sale.id, decision: "REJECTED" }}
              fields={[
                { name: "reason", label: "Motivo de rechazo (mínimo 10 caracteres)", required: true, maxLength: 500 },
              ]}
              submit="Rechazar transferencia"
            />
          </div>
        )}
        {sale.payment && <CompensationPanel source="SALE" sourceId={sale.payment.id} />}{" "}
      </article>
      <Link href="/ventas" className="record-link no-print back-link">
        <ArrowLeft size={14} aria-hidden="true" /> Volver a ventas
      </Link>
    </>
  );
}
