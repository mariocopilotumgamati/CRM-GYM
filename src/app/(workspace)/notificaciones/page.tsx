import Link from "next/link";
import { BellOff, Landmark } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { requireRole } from "@/lib/auth/session";
import { formatMoney } from "@/lib/format";
import { listPendingTransfers } from "@/services/payments";
export default async function Notifications() {
  const ctx = await requireRole(["ADMIN"]);
  const { payments: rows, sales } = await listPendingTransfers(ctx);
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Notificaciones</h1>
          <p>Transferencias que requieren revisión bancaria</p>
        </div>
      </div>
      <section className="card record-card">
        {rows.map((p) => (
          <p className="record-help notice-row" key={p.id}>
            <Landmark size={16} strokeWidth={1.75} aria-hidden="true" />
            <Link className="record-link" href={`/pagos/${p.id}`}>
              Revisar transferencia {p.reference} · {formatMoney(p.amount)}
            </Link>{" "}
            · Registró {p.recordedBy.name}
          </p>
        ))}
        {sales.map((s) => (
          <p className="notice-row" key={s.saleId}>
            <Landmark size={16} strokeWidth={1.75} aria-hidden="true" />
            <Link className="record-link" href={`/ventas/${s.saleId}`}>
              Revisar venta por transferencia {s.reference} · {formatMoney(s.amount)}
            </Link>
          </p>
        ))}
        {!rows.length && !sales.length && (
          <EmptyState
            icon={BellOff}
            title="No hay transferencias pendientes"
            hint="Cuando alguien registre una transferencia con comprobante, aparecerá aquí para aprobarla."
          />
        )}
        <p className="record-help">Esta bandeja refleja pagos pendientes guardados. No se envían mensajes externos.</p>
      </section>
    </>
  );
}
