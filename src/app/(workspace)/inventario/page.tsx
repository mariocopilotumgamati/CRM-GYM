import { randomUUID } from "node:crypto";
import { ExportButton } from "@/components/export-button";
import { PackageOpen, History } from "lucide-react";
import { InlineEdit } from "@/components/inline-edit";
import { EmptyState } from "@/components/empty-state";
import { requireRole } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { RecordForm, type Field } from "@/components/record-form";
import type { Product } from "@/generated/prisma/client";
import { QuickProductForm } from "@/components/quick-product-form";
import { BarcodeField } from "@/components/barcode-field";
import { InventoryScanner } from "@/components/inventory-scanner";
import Link from "next/link";
import Image from "next/image";
import { productImageUrl } from "@/lib/product-image";

const fields = (p?: Product): Field[] => [
  { name: "sku", label: "SKU", value: p?.sku, required: true, maxLength: 60 },
  { name: "name", label: "Nombre", value: p?.name, required: true, maxLength: 120 },
  { name: "category", label: "Categoría", value: p?.category, required: true, maxLength: 80 },
  { name: "cost", label: "Costo Q", value: p?.cost.toFixed(2), required: true },
  { name: "price", label: "Precio Q", value: p?.price.toFixed(2), required: true },
  { name: "minimumStock", label: "Stock mínimo", type: "number", value: String(p?.minimumStock ?? 0), min: "0", max: "1000000", required: true },
  { name: "isActive", label: "Disponible para venta", type: "checkbox", checked: p?.isActive ?? true },
];
const quick = (p: Product): Record<string, string> => ({ id: p.id, version: String(p.version), sku: p.sku, name: p.name, barcode: p.barcode ?? "", category: p.category, cost: p.cost.toFixed(2), price: p.price.toFixed(2), minimumStock: String(p.minimumStock), ...(p.isActive ? { isActive: "on" } : {}) });
export default async function Inventory({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const ctx = await requireRole(["ADMIN"]);
  const { q = "" } = await searchParams;
  const products = await getDb().product.findMany({ where: { gymId: ctx.gym.id, OR: [{ name: { contains: q.slice(0,120), mode: "insensitive" } }, { sku: { contains: q.slice(0,120), mode: "insensitive" } }, { barcode: q.slice(0,60) }] }, orderBy: { name: "asc" }, take: 100, include: { image: { select: { updatedAt: true } } } });
  const movements = await getDb().inventoryMovement.findMany({ where: { gymId: ctx.gym.id }, include: { product: { select: { name: true } }, actor: { select: { name: true } } }, orderBy: { createdAt: "desc" }, take: 50 });
  const categories = (await getDb().product.findMany({ where: { gymId: ctx.gym.id }, distinct: ["category"], select: { category: true }, orderBy: { category: "asc" }, take: 12 })).map(c => c.category);
  return <><div className="page-heading"><div><p className="eyebrow muted-eyebrow">TIENDA Y INVENTARIO</p><h1>Productos<span className="heading-dot">.</span></h1><p>Agrega foto, código de barras, precio y existencias.</p></div><ExportButton kind="products" /></div>
    <QuickProductForm categories={categories} />
    <InventoryScanner key={randomUUID()} />
    <form className="record-form"><label>Buscar por nombre, SKU o código de barras<input className="input" name="q" defaultValue={q} maxLength={120} /></label><button className="record-link">Buscar</button></form>
    <p className="record-help">Hasta 100 productos por búsqueda.</p>
    {products.map(p => <details className="card record-card" key={p.id}><summary>{p.image && <Image unoptimized className="product-thumb" src={productImageUrl(p.id, p.image.updatedAt)} width={40} height={40} alt="" />}<span className="code-chip">{p.sku}</span> {p.name} · Stock físico: {p.stock} · Reservado: {p.reservedStock} · Disponible: {p.stock - p.reservedStock} {p.stock - p.reservedStock <= p.minimumStock && <span className="pill pill-warn">Stock bajo</span>} {!p.isActive && <span className="pill pill-neutral">Inactivo</span>}</summary>
      <div className="inline-row"><span className="meta-line">Nombre</span><InlineEdit operation="product" name="name" label={`nombre de ${p.name}`} value={p.name} maxLength={120} hidden={quick(p)} />
        <span className="meta-line">Precio</span><InlineEdit operation="product" name="price" label={`precio de ${p.name}`} value={p.price.toFixed(2)} type="number" hidden={quick(p)}><strong className="money">Q {p.price.toFixed(2)}</strong></InlineEdit></div>
      <RecordForm key={p.version} operation="product" hidden={{ id: p.id, version: String(p.version) }} fields={fields(p)}><BarcodeField value={p.barcode}/><label className="form-field"><span>Cambiar foto (PNG, máximo 1 MB)</span><input className="input" name="image" type="file" accept="image/png" /></label>{p.image && <label className="record-checkbox"><input type="checkbox" name="removeImage" />Quitar foto actual</label>}</RecordForm>
      {p.barcode&&<Link className="record-link" href={`/inventario/${p.id}/etiqueta`}>Imprimir etiqueta</Link>}
      <h2>Ajustar existencias</h2><RecordForm operation="stock" hidden={{ productId: p.id, requestKey: randomUUID() }} fields={[{ name: "delta", label: "Cantidad (+ entrada / − salida)", type: "number", required: true, min: "-1000000", max: "1000000" }, { name: "reason", label: "Motivo (mínimo 10 caracteres)", required: true, maxLength: 500 }]} submit="Registrar movimiento" />
    </details>)}{!products.length && <EmptyState icon={PackageOpen} title="No hay productos para esta búsqueda" hint="Prueba con otro nombre, SKU o código de barras, o agrega uno con «Agregar producto»." />}
    <section className="card record-card"><h2>Últimos 50 movimientos</h2>{!!movements.length && <div className="table-scroll"><table className="data-table"><thead><tr><th>Fecha</th><th>Producto</th><th>Cambio</th><th>Motivo</th><th>Responsable</th></tr></thead><tbody>{movements.map(m => <tr key={m.id}><td>{m.createdAt.toLocaleString("es-GT", { timeZone: "America/Guatemala" })}</td><td>{m.product.name}</td><td><span className={`pill ${m.delta > 0 ? "pill-ok" : "pill-bad"}`}>{m.delta > 0 ? "+" : ""}{m.delta}</span></td><td>{m.reason}</td><td>{m.actor.name}</td></tr>)}</tbody></table></div>}{!movements.length && <EmptyState icon={History} title="Aún no hay movimientos" hint="Cada entrada, salida o venta de producto aparecerá aquí." />}</section>
  </>;
}
