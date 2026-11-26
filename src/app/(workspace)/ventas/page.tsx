import Link from "next/link";
import { randomUUID } from "node:crypto";
import { requireSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { SaleForm } from "@/components/sale-form";
export default async function Sales() {
  const ctx = await requireSession();
  const products = await getDb().product.findMany({ where: { gymId: ctx.gym.id, isActive: true, stock: { gt: 0 } }, orderBy: { name: "asc" }, take: 500, select: { id: true, sku: true, name: true, price: true, stock: true, version: true } });
  const sales = await getDb().sale.findMany({ where: { gymId: ctx.gym.id, ...(ctx.user.role === "STAFF" ? { actorId: ctx.user.id } : {}) }, orderBy: { createdAt: "desc" }, take: 50 });
  return <><div className="page-heading"><div><h1>Punto de venta</h1><p>Productos en efectivo. Stock y cobro se guardan juntos.</p></div></div><section className="card record-card"><h2>Nueva venta</h2>{products.length ? <SaleForm requestKey={randomUUID()} products={products.map(p => ({ ...p, price: p.price.toFixed(2) }))} /> : <p>No hay productos con existencias. ADMIN puede registrar entradas en Inventario.</p>}{products.length === 500 && <p>Se muestran los primeros 500 productos disponibles.</p>}</section><section className="card record-card"><h2>Últimas 50 ventas {ctx.user.role === "STAFF" ? "propias" : "del gimnasio"}</h2>{sales.map(s => <p key={s.id}><Link className="record-link" href={`/ventas/${s.id}`}>{s.createdAt.toLocaleString("es-GT", { timeZone: "America/Guatemala" })} · Q {s.total.toFixed(2)} · Confirmada</Link></p>)}{!sales.length && <p>Aún no hay ventas.</p>}</section></>;
}
