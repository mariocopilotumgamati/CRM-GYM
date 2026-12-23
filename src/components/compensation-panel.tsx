import { formatDateTime, formatMoney } from "@/lib/format";
import { randomUUID } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { requireSession } from "@/lib/auth/session";
import { CompensationForm } from "@/components/compensation-form";
import { getCompensationContext } from "@/services/compensations";

export async function CompensationPanel({ source, sourceId }: { source: "MEMBERSHIP" | "SALE"; sourceId: string }) {
  const ctx = await requireSession();
  const data = await getCompensationContext(ctx, source, sourceId);
  if (!data) return null;
  const { sale, original, entries } = data;
  const total = entries.reduce((sum, c) => sum.plus(c.amount), new Prisma.Decimal(0));
  const remaining = original.amount.minus(total);
  const items =
    sale?.sale.items.map((i) => ({
      id: i.id,
      name: i.name,
      price: i.price.toFixed(2),
      available:
        i.quantity -
        entries
          .flatMap((c) => c.items)
          .filter((c) => c.saleItemId === i.id)
          .reduce((sum, c) => sum + c.quantity, 0),
    })) ?? [];
  const state = entries.some((c) => c.kind === "VOID")
    ? { label: "Cobro anulado", tone: "danger" }
    : entries.length === 0
      ? { label: "Sin devoluciones", tone: "ok" }
      : remaining.isZero()
        ? { label: "Devolución total", tone: "danger" }
        : { label: "Devolución parcial", tone: "warn" };
  const canRegister = ctx.user.role === "ADMIN" && (remaining.gt(0) || entries.length === 0);
  return (
    <section className="comp-panel no-print" aria-labelledby="comp-panel-title">
      <header className="comp-panel-head">
        <div>
          <h2 id="comp-panel-title">Anulaciones y devoluciones</h2>
          <p>El recibo conserva el cobro original; lo que se reintegra queda aquí, con su motivo.</p>
        </div>
        <span className={`comp-state comp-state-${state.tone}`}>{state.label}</span>
      </header>
      <dl className="comp-summary">
        <div>
          <dt>Cobro original</dt>
          <dd>{formatMoney(original.amount)}</dd>
        </div>
        <div>
          <dt>Reintegrado</dt>
          <dd className={total.gt(0) ? "comp-out" : undefined}>{formatMoney(total)}</dd>
        </div>
        <div className="comp-net">
          <dt>Neto vigente</dt>
          <dd>{formatMoney(remaining)}</dd>
        </div>
      </dl>
      {entries.length > 0 && (
        <ol className="comp-history" aria-label="Historial de compensaciones">
          {entries.map((c) => (
            <li key={c.id}>
              <div className="comp-history-main">
                <strong>{c.kind === "VOID" ? "Anulación" : "Devolución"}</strong>
                <span className="comp-out">− {formatMoney(c.amount)}</span>
              </div>
              <p>{c.reason}</p>
              {c.items.map((i) => (
                <p key={i.id} className="comp-history-item">
                  {i.saleItem.name}: {i.quantity} {i.quantity === 1 ? "unidad" : "unidades"} ·{" "}
                  {i.restock ? "repuestas al inventario" : "sin reposición"}
                </p>
              ))}
              <small>
                {c.actor.name} · {formatDateTime(c.createdAt)}
                {c.reference && ` · Ref. ${c.reference}`}
              </small>
            </li>
          ))}
        </ol>
      )}
      {canRegister && (
        <details className="comp-register no-print">
          <summary>Registrar anulación o devolución</summary>
          <CompensationForm
            source={source}
            sourceId={sourceId}
            original={original.amount.toFixed(2)}
            remaining={remaining.toFixed(2)}
            method={original.method}
            revision={entries.length}
            requestKey={randomUUID()}
            items={items}
          />
        </details>
      )}
    </section>
  );
}
