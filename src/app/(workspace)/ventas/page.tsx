import Link from "next/link";
import { randomUUID } from "node:crypto";
import { requireSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { productImageUrl } from "@/lib/product-image";
import { SaleForm } from "@/components/sale-form";
import { getAvailablePromotions } from "@/services/promotions";
export default async function Sales() {
  const ctx = await requireSession();
  const [products, availablePromotions] = await Promise.all([
    getDb().product.findMany({ where: { gymId: ctx.gym.id, isActive: true, stock: { gt: 0 } }, orderBy: { name: "asc" }, take: 500, select: { id: true, sku: true, name: true, price: true, stock: true, reservedStock: true, version: true, image: { select: { updatedAt: true } } } }),
    getAvailablePromotions(ctx, "product"),
  ]);
  const sales = await getDb().sale.findMany({ where: { gymId: ctx.gym.id, ...(ctx.user.role === "STAFF" ? { actorId: ctx.user.id } : {}) }, orderBy: { createdAt: "desc" }, take: 50, include: { payment: { select: { status: true, _count: {select: {compensations:true}} } } } });
  return <><div className="page-heading"><div><h1>Vender</h1><p>Toca un producto o escanea su código.</p></div></div><section aria-label="Nueva venta"><SaleForm requestKey={randomUUID()} products={products.map(p => ({ ...p, price: p.price.toFixed(2), stock: p.stock - p.reservedStock, image: p.image ? productImageUrl(p.id, p.image.updatedAt) : null }))} promotions={availablePromotions.map(p => ({ id: p.id, name: p.name, kind: p.kind, value: p.value, startsAt: p.startsAt.toISOString(), endsAt: p.endsAt.toISOString(), isActive: p.isActive, items: p.items }))} />{products.length === 500 && <p>La lista muestra los primeros 500 productos; el lector consulta todo el catálogo del gimnasio.</p>}</section><section className="card record-card"><h2>Últimas 50 ventas {ctx.user.role === "STAFF" ? "propias" : "del gimnasio"}</h2>{sales.map(s => <p key={s.id}><Link className="record-link" href={`/ventas/${s.id}`}>{s.createdAt.toLocaleString("es-GT", { timeZone: "America/Guatemala" })} · Q {s.total.toFixed(2)} · {s.payment?.status === "CONFIRMED" ? "Confirmada" : s.payment?.status === "PENDING" ? "Pendiente" : "Rechazada"}{!!s.payment?._count.compensations && ` (${s.payment._count.compensations} compensaciones)`}</Link></p>)}{!sales.length && <p>Aún no hay ventas.</p>}</section></>;
}
