import Link from "next/link";
import { randomUUID } from "node:crypto";
import { requireSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { SaleForm } from "@/components/sale-form";
export default async function Sales() {
  const ctx = await requireSession();
  const products = await getDb().product.findMany({ where: { gymId: ctx.gym.id, isActive: true, stock: { gt: 0 } }, orderBy: { name: "asc" }, take: 500, select: { id: true, sku: true, name: true, price: true, stock: true, reservedStock: true, version: true } });
  const sales = await getDb().sale.findMany({ where: { gymId: ctx.gym.id, ...(ctx.user.role === "STAFF" ? { actorId: ctx.user.id } : {}) }, orderBy: { createdAt: "desc" }, take: 50, include: { payment: { select: { status: true, _count: {select: {compensations:true}} } } } });
  return <><div className="page-heading"><div><h1>Punto de venta</h1><p>Efectivo y transferencias con revisión ADMIN.</p></div></div><section className="card record-card"><h2>Nueva venta</h2>{products.length ? <SaleForm requestKey={randomUUID()} products={products.map(p => ({ ...p, price: p.price.toFixed(2), stock: p.stock - p.reservedStock }))} /> : <p>No hay productos con existencias. ADMIN puede registrar entradas en Inventario.</p>}{products.length === 500 && <p>Se muestran los primeros 500 productos disponibles.</p>}</section><section className="card record-card"><h2>Últimas 50 ventas {ctx.user.role === "STAFF" ? "propias" : "del gimnasio"}</h2>{sales.map(s => <p key={s.id}><Link className="record-link" href={`/ventas/${s.id}`}>{s.createdAt.toLocaleString("es-GT", { timeZone: "America/Guatemala" })} · Q {s.total.toFixed(2)} · {s.payment?.status === "CONFIRMED" ? "Confirmada" : s.payment?.status === "PENDING" ? "Pendiente" : "Rechazada"}{!!s.payment?._count.compensations && ` (${s.payment._count.compensations} compensaciones)`}</Link></p>)}{!sales.length && <p>Aún no hay ventas.</p>}</section></>;
}
