import { formatDateTime, formatMoney } from "@/lib/format";
import { randomUUID } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { requireSession } from "@/lib/auth/session";
import { CompensationForm } from "@/components/compensation-form";

export async function CompensationPanel({ source, sourceId }: { source: "MEMBERSHIP" | "SALE"; sourceId: string }) {
  const ctx = await requireSession();
  const payment =
    source === "MEMBERSHIP"
      ? await getDb().payment.findFirst({
          where: {
            id: sourceId,
            gymId: ctx.gym.id,
            ...(ctx.user.role === "STAFF" ? { recordedById: ctx.user.id } : {}),
          },
          select: { amount: true, status: true, method: true },
        })
      : null;
  const sale =
    source === "SALE"
      ? await getDb().salePayment.findFirst({
          where: {
            id: sourceId,
            gymId: ctx.gym.id,
            ...(ctx.user.role === "STAFF" ? { sale: { actorId: ctx.user.id } } : {}),
          },
          select: {
            amount: true,
            status: true,
            method: true,
            sale: { select: { items: { select: { id: true, name: true, price: true, quantity: true } } } },
          },
        })
      : null;
  const original = payment ?? sale;
  if (!original || original.status !== "CONFIRMED") return null;
  const entries = await getDb().compensation.findMany({
    where: { gymId: ctx.gym.id, ...(payment ? { paymentId: sourceId } : { salePaymentId: sourceId }) },
    include: { actor: { select: { name: true } }, items: { include: { saleItem: { select: { name: true } } } } },
    orderBy: { revision: "asc" },
  });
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
  return (
    <section className="record-card">
      <h2>Anulaciones y devoluciones</h2>
      <p>
        Cobro original: {formatMoney(original.amount)} · Reintegrado: {formatMoney(total)} · Neto:{" "}
        {formatMoney(remaining)}
      </p>
      {entries.length > 0 && (
        <p>
          {entries.some((c) => c.kind === "VOID")
            ? "Cobro anulado"
            : remaining.isZero()
              ? "Devolución total"
              : "Devolución parcial"}
          . El recibo acredita el cobro histórico; debe leerse junto con estas compensaciones.
        </p>
      )}
      {entries.map((c) => (
        <div key={c.id}>
          <p>
            {c.kind === "VOID" ? "Anulación" : "Devolución"} {c.id} · {formatMoney(c.amount)} · {c.actor.name} ·{" "}
            {formatDateTime(c.createdAt)}
          </p>
          <p>
            Motivo: {c.reason}
            {c.reference && ` · Referencia: ${c.reference}`}
          </p>
          {c.items.map((i) => (
            <p key={i.id}>
              {i.saleItem.name}: {i.quantity} unidades · {i.restock ? "Repuestas" : "Sin reposición"}
            </p>
          ))}
        </div>
      ))}
      {ctx.user.role === "ADMIN" && (remaining.gt(0) || entries.length === 0) && (
        <details className="no-print">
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
