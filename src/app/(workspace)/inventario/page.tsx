import { randomUUID } from "node:crypto";
import { requireRole } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { RecordForm, type Field } from "@/components/record-form";
import type { Product } from "@/generated/prisma/client";

const fields = (p?: Product): Field[] => [
  { name: "sku", label: "SKU", value: p?.sku, required: true, maxLength: 60 },
  { name: "name", label: "Nombre", value: p?.name, required: true, maxLength: 120 },
  { name: "category", label: "Categoría", value: p?.category, required: true, maxLength: 80 },
  { name: "cost", label: "Costo Q", value: p?.cost.toFixed(2), required: true },
  { name: "price", label: "Precio Q", value: p?.price.toFixed(2), required: true },
  { name: "minimumStock", label: "Stock mínimo", type: "number", value: String(p?.minimumStock ?? 0), min: "0", max: "1000000", required: true },
  { name: "isActive", label: "Disponible para venta", type: "checkbox", checked: p?.isActive ?? true },
];
export default async function Inventory({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const ctx = await requireRole(["ADMIN"]);
  const { q = "" } = await searchParams;
  const products = await getDb().product.findMany({ where: { gymId: ctx.gym.id, OR: [{ name: { contains: q.slice(0,120), mode: "insensitive" } }, { sku: { contains: q.slice(0,120), mode: "insensitive" } }] }, orderBy: { name: "asc" }, take: 100 });
  const movements = await getDb().inventoryMovement.findMany({ where: { gymId: ctx.gym.id }, include: { product: { select: { name: true } }, actor: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 50 });
  return <><div className="page-heading"><div><h1>Inventario</h1><p>Entradas positivas y salidas negativas con motivo. No se admite stock negativo.</p></div></div>
    <details className="card record-card"><summary>Nuevo producto</summary><RecordForm operation="product" fields={fields()} /></details>
    <form className="record-form"><label>Buscar por nombre o SKU<input className="input" name="q" defaultValue={q} maxLength={120} /></label><button className="record-link">Buscar</button></form>
    <p className="record-help">Hasta 100 productos por búsqueda.</p>
    {products.map(p => <details className="card record-card" key={p.id}><summary>{p.sku} · {p.name} · Stock físico: {p.stock} · Reservado: {p.reservedStock} · Disponible: {p.stock - p.reservedStock} {p.stock - p.reservedStock <= p.minimumStock ? "· Stock bajo" : ""} {!p.isActive && "· Inactivo"}</summary>
      <RecordForm operation="product" hidden={{ id: p.id, version: String(p.version) }} fields={fields(p)} />
      <h2>Ajustar existencias</h2><RecordForm operation="stock" hidden={{ productId: p.id, requestKey: randomUUID() }} fields={[{ name: "delta", label: "Cantidad (+ entrada / − salida)", type: "number", required: true, min: "-1000000", max: "1000000" }, { name: "reason", label: "Motivo (mínimo 10 caracteres)", required: true, maxLength: 500 }]} submit="Registrar movimiento" />
    </details>)}{!products.length && <p>No hay productos para esta búsqueda.</p>}
    <section className="card record-card"><h2>Últimos 50 movimientos</h2>{movements.map(m => <p key={m.id}>{m.createdAt.toLocaleString("es-GT", { timeZone: "America/Guatemala" })} · {m.product.name}: {m.delta > 0 ? "+" : ""}{m.delta} · {m.reason} · {m.actor.name}</p>)}{!movements.length && <p>Aún no hay movimientos.</p>}</section>
  </>;
}
