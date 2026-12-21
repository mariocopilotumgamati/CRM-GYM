import { formatDateTime } from "@/lib/format";
import { randomUUID } from "node:crypto";
import { ExportButton } from "@/components/export-button";
import { PackageOpen, History, Printer, Search } from "lucide-react";
import { InlineEdit } from "@/components/inline-edit";
import { EmptyState } from "@/components/empty-state";
import { requireRole } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { RecordForm, type Field } from "@/components/record-form";
import type { Product } from "@/generated/prisma/client";
import { QuickProductForm } from "@/components/quick-product-form";
import { StockAdjustForm } from "@/components/stock-adjust-form";
import { BarcodeField } from "@/components/barcode-field";
import { InventoryScanner } from "@/components/inventory-scanner";
import Link from "next/link";
import Image from "next/image";
import { productImageUrl } from "@/lib/product-image";
import { Pill } from "@/components/status-pill";
import { DataTable } from "@/components/data-table";
import { AutoFilterForm } from "@/components/auto-filter-form";

const fields = (p?: Product): Field[] => [
  { name: "sku", label: "SKU", value: p?.sku, required: true, maxLength: 60 },
  { name: "name", label: "Nombre", value: p?.name, required: true, maxLength: 120 },
  { name: "category", label: "Categoría", value: p?.category, required: true, maxLength: 80 },
  { name: "cost", label: "Costo Q", value: p?.cost.toFixed(2), required: true },
  { name: "price", label: "Precio Q", value: p?.price.toFixed(2), required: true },
  {
    name: "minimumStock",
    label: "Stock mínimo",
    type: "number",
    value: String(p?.minimumStock ?? 0),
    min: "0",
    max: "1000000",
    required: true,
  },
  { name: "isActive", label: "Disponible para venta", type: "checkbox", checked: p?.isActive ?? true },
];
const quick = (p: Product): Record<string, string> => ({
  id: p.id,
  version: String(p.version),
  sku: p.sku,
  name: p.name,
  barcode: p.barcode ?? "",
  category: p.category,
  cost: p.cost.toFixed(2),
  price: p.price.toFixed(2),
  minimumStock: String(p.minimumStock),
  ...(p.isActive ? { isActive: "on" } : {}),
});
const stockFilters = [
  ["all", "Todos"],
  ["low", "Stock bajo"],
  ["active", "Disponibles"],
  ["inactive", "Inactivos"],
] as const;
export default async function Inventory({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; f?: string; cat?: string }>;
}) {
  const ctx = await requireRole(["ADMIN"]);
  const { q = "", f: fp, cat: cp = "" } = await searchParams;
  const f = stockFilters.find((s) => s[0] === fp)?.[0] ?? "all";
  const cat = cp.slice(0, 80);
  const href = (o: Record<string, string>) =>
    `/inventario?${new URLSearchParams(Object.entries({ q, f, cat, ...o }).filter(([k, v]) => v && !(k === "f" && v === "all")))}`;
  // Productos, movimientos y categorías no dependen entre sí: se piden a la vez.
  const foundQuery = getDb().product.findMany({
    where: {
      gymId: ctx.gym.id,
      ...(cat ? { category: cat } : {}),
      ...(f === "active" ? { isActive: true } : f === "inactive" ? { isActive: false } : {}),
      OR: [
        { name: { contains: q.slice(0, 120), mode: "insensitive" } },
        { sku: { contains: q.slice(0, 120), mode: "insensitive" } },
        { barcode: q.slice(0, 60) },
      ],
    },
    orderBy: { name: "asc" },
    take: f === "low" ? 500 : 100,
    include: { image: { select: { updatedAt: true } } },
  });
  const movementsQuery = getDb().inventoryMovement.findMany({
    where: { gymId: ctx.gym.id },
    include: { product: { select: { name: true } }, actor: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  const categoriesQuery = getDb().product.findMany({
    where: { gymId: ctx.gym.id },
    distinct: ["category"],
    select: { category: true },
    orderBy: { category: "asc" },
    take: 12,
  });
  const [found, movements, categoryRows] = await Promise.all([foundQuery, movementsQuery, categoriesQuery]);
  const categories = categoryRows.map((c) => c.category);
  const products = (f === "low" ? found.filter((p) => p.stock - p.reservedStock <= p.minimumStock) : found).slice(
    0,
    100,
  );
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow muted-eyebrow">TIENDA Y INVENTARIO</p>
          <h1>
            Productos<span className="heading-dot">.</span>
          </h1>
          <p>Agrega foto, código de barras, precio y existencias.</p>
        </div>
        <ExportButton
          kind="products"
          query={`?${new URLSearchParams(Object.entries({ q, f, cat }).filter(([, v]) => v))}`}
        />
      </div>
      <QuickProductForm categories={categories} />
      <InventoryScanner key={randomUUID()} />
      <AutoFilterForm action="/inventario" className="directory-bar" role="search">
        <div className="directory-search">
          <Search size={16} aria-hidden="true" />
          <input
            className="input"
            name="q"
            defaultValue={q}
            maxLength={120}
            placeholder="Nombre, SKU o código"
            aria-label="Buscar por nombre, SKU o código de barras"
          />
        </div>
        <input type="hidden" name="f" value={f} />
        <input type="hidden" name="cat" value={cat} />
      </AutoFilterForm>
      <div className="filter-groups">
        <div className="chips" role="group" aria-label="Estado del inventario">
          {stockFilters.map(([v, l]) => (
            <a key={v} className="chip" href={href({ f: v })} aria-current={f === v ? "true" : undefined}>
              {l}
            </a>
          ))}
        </div>
        {categories.length > 1 && (
          <div className="chips" role="group" aria-label="Categoría">
            {["", ...categories].map((c) => (
              <a key={c} className="chip" href={href({ cat: c })} aria-current={cat === c ? "true" : undefined}>
                {c || "Todas las categorías"}
              </a>
            ))}
          </div>
        )}
      </div>
      <p className="record-help">Hasta 100 productos por búsqueda.</p>
      {products.map((p) => (
        <details className="card record-card" key={p.id}>
          <summary className="product-summary">
            {p.image ? (
              <Image
                unoptimized
                className="product-thumb"
                src={productImageUrl(p.id, p.image.updatedAt)}
                width={48}
                height={48}
                alt=""
              />
            ) : (
              <span className="product-thumb product-thumb-empty" aria-hidden="true">
                <PackageOpen size={20} />
              </span>
            )}
            <span className="product-summary-main">
              <strong>{p.name}</strong>
              <small>
                <span className="code-chip">{p.sku}</span> · {p.category}
              </small>
            </span>
            <span className="product-summary-price money">Q {p.price.toFixed(2)}</span>
            <span className="product-summary-stock">
              <strong>{p.stock - p.reservedStock}</strong>
              <small>disponibles{p.reservedStock ? ` · ${p.reservedStock} reservadas` : ""}</small>
            </span>
            <span className="product-summary-pills">
              {p.stock - p.reservedStock <= p.minimumStock && <Pill tone="warn">Stock bajo</Pill>}
              {!p.isActive && <Pill tone="neutral">Inactivo</Pill>}
            </span>
          </summary>
          <div className="inline-row">
            <span className="meta-line">Nombre</span>
            <InlineEdit
              operation="product"
              name="name"
              label={`nombre de ${p.name}`}
              value={p.name}
              maxLength={120}
              hidden={quick(p)}
            />
            <span className="meta-line">Precio</span>
            <InlineEdit
              operation="product"
              name="price"
              label={`precio de ${p.name}`}
              value={p.price.toFixed(2)}
              type="number"
              hidden={quick(p)}
            >
              <strong className="money">Q {p.price.toFixed(2)}</strong>
            </InlineEdit>
          </div>
          <h3 className="product-section-title">Datos del producto</h3>
          <RecordForm
            key={p.version}
            operation="product"
            hidden={{ id: p.id, version: String(p.version) }}
            fields={fields(p)}
          >
            <BarcodeField value={p.barcode} />
            <label className="form-field">
              <span>Cambiar foto (PNG, JPG o WebP, máximo 2 MB)</span>
              <input
                className="input"
                name="image"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                data-max-bytes={2 * 1024 * 1024}
              />
            </label>
            {p.image && (
              <label className="record-checkbox">
                <input type="checkbox" name="removeImage" />
                Quitar foto actual
              </label>
            )}
          </RecordForm>
          {p.barcode && (
            <p className="product-extra-actions">
              <Link className="button button-outline button-sm" href={`/inventario/${p.id}/etiqueta`}>
                <Printer size={14} aria-hidden="true" /> Imprimir etiqueta
              </Link>
            </p>
          )}
          <h3 className="product-section-title">Ajustar existencias</h3>
          <StockAdjustForm productId={p.id} requestKey={randomUUID()} stock={p.stock} />
        </details>
      ))}
      {!products.length && (
        <EmptyState
          kind={q || cp || fp ? "filtered" : "empty"}
          clearHref="/inventario"
          icon={PackageOpen}
          title="No hay productos para esta búsqueda"
          hint="Prueba con otro nombre, SKU o código de barras, o agrega uno con «Agregar producto»."
        />
      )}
      <section className="card record-card">
        <h2>Últimos 50 movimientos</h2>
        {!!movements.length && (
          <DataTable label="Movimientos de inventario" stack>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Producto</th>
                <th>Cambio</th>
                <th>Motivo</th>
                <th>Responsable</th>
              </tr>
            </thead>
            <tbody>
              {movements.map((m) => (
                <tr key={m.id}>
                  <td>{formatDateTime(m.createdAt)}</td>
                  <td>{m.product.name}</td>
                  <td>
                    <Pill tone={m.delta > 0 ? "ok" : "bad"}>
                      {m.delta > 0 ? "+" : ""}
                      {m.delta}
                    </Pill>
                  </td>
                  <td data-label="Motivo">{m.reason}</td>
                  <td data-label="Responsable">{m.actor.name}</td>
                </tr>
              ))}
            </tbody>
          </DataTable>
        )}
        {!movements.length && (
          <EmptyState
            icon={History}
            title="Aún no hay movimientos"
            hint="Cada entrada, salida o venta de producto aparecerá aquí."
          />
        )}
      </section>
    </>
  );
}
