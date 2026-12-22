import { formatDateTime, formatMoney } from "@/lib/format";
import Link from "next/link";
import { Receipt } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { StatusPill } from "@/components/status-pill";
import { randomUUID } from "node:crypto";
import { requireSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { productImageUrl } from "@/lib/product-image";
import { SaleForm } from "@/components/sale-form";
import { getAvailablePromotions } from "@/services/promotions";
import { DataTable } from "@/components/data-table";
import { openShiftOf } from "@/lib/cash-shift";
export default async function Sales() {
  const ctx = await requireSession();
  const [products, availablePromotions, shift] = await Promise.all([
    getDb().product.findMany({
      where: { gymId: ctx.gym.id, isActive: true, stock: { gt: 0 } },
      orderBy: { name: "asc" },
      take: 500,
      select: {
        id: true,
        sku: true,
        name: true,
        category: true,
        minimumStock: true,
        price: true,
        stock: true,
        reservedStock: true,
        version: true,
        image: { select: { updatedAt: true } },
      },
    }),
    getAvailablePromotions(ctx, "product"),
    openShiftOf(getDb(), ctx.gym.id, ctx.user.id),
  ]);
  const sales = await getDb().sale.findMany({
    where: { gymId: ctx.gym.id, ...(ctx.user.role === "STAFF" ? { actorId: ctx.user.id } : {}) },
    orderBy: { createdAt: "desc" },
    take: 50,
    include: { payment: { select: { status: true, _count: { select: { compensations: true } } } } },
  });
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Vender</h1>
          <p>Toca un producto o escanea su código.</p>
        </div>
      </div>
      <section aria-label="Nueva venta">
        <SaleForm
          shiftOpen={!!shift}
          requestKey={randomUUID()}
          products={products.map((p) => ({
            ...p,
            price: p.price.toFixed(2),
            stock: p.stock - p.reservedStock,
            image: p.image ? productImageUrl(p.id, p.image.updatedAt) : null,
          }))}
          promotions={availablePromotions.map((p) => ({
            id: p.id,
            name: p.name,
            kind: p.kind,
            value: p.value,
            startsAt: p.startsAt.toISOString(),
            endsAt: p.endsAt.toISOString(),
            isActive: p.isActive,
            items: p.items,
          }))}
        />
        {products.length === 500 && (
          <p>La lista muestra los primeros 500 productos; el lector consulta todo el catálogo del gimnasio.</p>
        )}
      </section>
      <section className="card record-card">
        <h2>Últimas 50 ventas {ctx.user.role === "STAFF" ? "propias" : "del gimnasio"}</h2>
        {!!sales.length && (
          <DataTable label="Ventas registradas" stack>
            <thead>
              <tr>
                <th>Fecha</th>
                <th className="num">Total</th>
                <th>Estado</th>
                <th>
                  <span className="sr-only">Detalle</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {sales.map((s) => (
                <tr key={s.id}>
                  <td>{formatDateTime(s.createdAt)}</td>
                  <td className="num">
                    <strong className="money">{formatMoney(s.total)}</strong>
                  </td>
                  <td>
                    <StatusPill
                      status={s.payment?.status ?? "REJECTED"}
                      label={
                        s.payment?.status === "CONFIRMED"
                          ? "Confirmada"
                          : s.payment?.status === "PENDING"
                            ? "Pendiente"
                            : "Rechazada"
                      }
                    />
                    {!!s.payment?._count.compensations && (
                      <small className="record-help"> {s.payment._count.compensations} compensaciones</small>
                    )}
                  </td>
                  <td className="actions-cell">
                    <Link className="record-link" href={`/ventas/${s.id}`}>
                      Ver venta
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        )}
        {!sales.length && (
          <EmptyState icon={Receipt} title="Aún no hay ventas" hint="Las ventas que registres aparecerán aquí." />
        )}
      </section>
    </>
  );
}
