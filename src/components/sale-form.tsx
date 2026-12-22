"use client";
import { Banknote, Landmark, PackageSearch, Search, ShoppingCart, Trash2 } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import Image from "next/image";
import { useActionState, useRef, useState } from "react";
import { useDebounced } from "@/lib/use-debounced";
import { operationAction } from "@/app/(workspace)/operations";
import { Button } from "@/components/ui/button";
import { ProductScanner } from "@/components/product-scanner";
import type { ScannedProduct } from "@/lib/product-barcode";
import { bestPromotionQuote, type PromotionOffer } from "@/lib/promotion-rules";
import { ActionError } from "@/components/action-error";
import { Pill } from "@/components/status-pill";
import { CashShiftNotice } from "@/components/cash-shift-notice";
import { formatMoney } from "@/lib/format";
type Product = {
  id: string;
  sku: string;
  name: string;
  category?: string;
  minimumStock?: number;
  price: string;
  stock: number;
  version: number;
  image?: string | null;
};
export function SaleForm({
  products,
  promotions,
  requestKey,
  shiftOpen = true,
}: {
  products: Product[];
  promotions: PromotionOffer[];
  requestKey: string;
  shiftOpen?: boolean;
}) {
  const [state, action, pending] = useActionState(operationAction, {});
  const [method, setMethod] = useState("CASH");
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<Record<string, number>>({});
  const cartRef = useRef(cart);
  const [catalog, setCatalog] = useState(products);
  const [scanning, setScanning] = useState(false);
  const [tendered, setTendered] = useState("");
  const [category, setCategory] = useState("");
  function changeCart(next: Record<string, number>) {
    cartRef.current = next;
    setCart(next);
  }
  function scanned(p: ScannedProduct) {
    const quantity = (cartRef.current[p.id] || 0) + 1;
    if (quantity > Math.min(10000, p.stock)) throw new Error(`No hay más unidades disponibles de ${p.name}.`);
    if (!cartRef.current[p.id] && Object.values(cartRef.current).filter((q) => q > 0).length >= 50)
      throw new Error("El carrito admite hasta 50 productos distintos.");
    setCatalog((current) =>
      current.some((item) => item.id === p.id) ? current.map((item) => (item.id === p.id ? p : item)) : [...current, p],
    );
    changeCart({ ...cartRef.current, [p.id]: quantity });
    return `${p.name}: ${quantity} en el carrito.`;
  }
  const items = catalog
    .filter((p) => cart[p.id] > 0)
    .map((p) => ({ productId: p.id, quantity: cart[p.id], version: p.version }));
  const quote = bestPromotionQuote(
    items.map((item) => {
      const product = catalog.find((candidate) => candidate.id === item.productId)!;
      return { productId: product.id, quantity: item.quantity, unitPrice: product.price };
    }),
    promotions,
  );
  const available = (p: Product) => Math.min(10000, p.stock);
  function setQuantity(p: Product, value: number) {
    if (value > 0 && !cartRef.current[p.id] && Object.values(cartRef.current).filter((q) => q > 0).length >= 50) return;
    changeCart({ ...cartRef.current, [p.id]: Math.max(0, Math.min(available(p), Math.trunc(value || 0))) });
  }
  /** Enter en el buscador agrega al carrito el SKU exacto o el único resultado; los límites de stock los aplica setQuantity. */
  function addFromSearch() {
    const text = query.trim().toLowerCase();
    if (!text) return;
    const matches = catalog.filter((p) => `${p.name} ${p.sku}`.toLowerCase().includes(text));
    const target = catalog.find((p) => p.sku.toLowerCase() === text) ?? (matches.length === 1 ? matches[0] : undefined);
    if (!target || available(target) < 1) return;
    setQuantity(target, (cartRef.current[target.id] || 0) + 1);
    setQuery("");
  }
  const categories = [...new Set(catalog.map((p) => p.category).filter((c): c is string => !!c))].sort((a, b) =>
    a.localeCompare(b, "es"),
  );
  const search = useDebounced(query);
  const shown = catalog.filter(
    (p) => (!category || p.category === category) && `${p.name} ${p.sku}`.toLowerCase().includes(search.toLowerCase()),
  );
  const units = Object.values(cart).reduce((sum, q) => sum + (q > 0 ? q : 0), 0);
  const inCart = catalog.filter((p) => cart[p.id] > 0);
  // Solo ayuda para calcular el vuelto; el servidor confirma el total.
  const change = tendered ? Math.round(Number(tendered) * 100) - Math.round(Number(quote.appliedTotal) * 100) : null;
  const busy = pending || scanning;

  return (
    <form action={action} className="pos">
      <input type="hidden" name="operation" value="sale" />
      <input type="hidden" name="requestKey" value={requestKey} />
      <input type="hidden" name="items" value={JSON.stringify(items)} />
      <input type="hidden" name="expectedTotal" value={quote.appliedTotal} />
      <input type="hidden" name="expectedPromotionId" value={quote.promotionId ?? ""} />
      <input type="hidden" name="method" value={method} />
      <div className="card pos-catalog">
        <ProductScanner purpose="sale" onProduct={scanned} onBusy={setScanning} disabled={pending} />
        <label className="form-field">
          <span>Buscar producto</span>
          <span className="input-group">
            <Search size={16} aria-hidden="true" />
            <input
              className="input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                addFromSearch();
              }}
              placeholder="Nombre o SKU · Enter agrega"
            />
          </span>
        </label>
        {categories.length > 1 && (
          <div className="chips" role="group" aria-label="Categorías">
            <button type="button" className="chip" aria-pressed={!category} onClick={() => setCategory("")}>
              Todas
            </button>
            {categories.map((c) => (
              <button
                type="button"
                key={c}
                className="chip"
                aria-pressed={category === c}
                onClick={() => setCategory(c)}
              >
                {c}
              </button>
            ))}
          </div>
        )}
        <div className="pos-grid">
          {shown.map((p) => (
            <button
              type="button"
              key={p.id}
              className="pos-tile"
              disabled={busy || (cart[p.id] || 0) >= available(p)}
              aria-label={`Agregar ${p.name}`}
              onClick={() => setQuantity(p, (cartRef.current[p.id] || 0) + 1)}
            >
              {p.image ? (
                <Image unoptimized src={p.image} width={120} height={96} alt="" />
              ) : (
                <span className="pos-placeholder" aria-hidden="true">
                  {p.name.slice(0, 1).toUpperCase()}
                </span>
              )}
              <strong>{p.name}</strong>
              <span>{formatMoney(p.price)}</span>
              <small
                className={
                  p.stock <= 0
                    ? "stock-out"
                    : p.minimumStock !== undefined && p.stock <= p.minimumStock
                      ? "stock-low"
                      : undefined
                }
              >
                {p.stock > 0 ? `${p.stock} disponibles` : "Agotado"}
                {p.stock > 0 && p.minimumStock !== undefined && p.stock <= p.minimumStock ? " · pocas" : ""}
              </small>
              {cart[p.id] > 0 && <b className="pos-badge">{cart[p.id]}</b>}
            </button>
          ))}
        </div>
        {!shown.length && (
          <EmptyState
            icon={PackageSearch}
            title="No hay productos para esta búsqueda"
            hint={
              catalog.length
                ? "Prueba con otro nombre o SKU, o escanea el código."
                : "Agrega productos en Productos para venderlos aquí."
            }
          />
        )}
      </div>
      {units > 0 && (
        <a className="pos-jump" href="#pos-cart">
          <ShoppingCart size={18} aria-hidden="true" /> Ver carrito · {units} ·{" "}
          <strong>{formatMoney(quote.appliedTotal)}</strong>
        </a>
      )}
      <div className="card pos-cart" id="pos-cart">
        <div className="pos-cart-head">
          <h2>
            <ShoppingCart size={18} strokeWidth={1.75} aria-hidden="true" />
            Carrito
          </h2>
          {units > 0 && (
            <>
              <Pill tone="info" dot={false}>
                {units} {units === 1 ? "unidad" : "unidades"}
              </Pill>
              <button type="button" className="pos-clear" onClick={() => changeCart({})} disabled={busy}>
                <Trash2 size={14} aria-hidden="true" /> Vaciar
              </button>
            </>
          )}
        </div>
        {!inCart.length && <p className="record-help pos-empty">Aún no has agregado productos.</p>}
        {inCart.map((p) => (
          <div className="pos-line" key={p.id}>
            <span>
              <strong>{p.name}</strong>
              <small>
                {formatMoney(p.price)} × {cart[p.id]} = <b>{formatMoney(Number(p.price) * cart[p.id])}</b>
              </small>
            </span>
            <button
              type="button"
              aria-label={`Quitar uno de ${p.name}`}
              disabled={busy}
              onClick={() => setQuantity(p, cart[p.id] - 1)}
            >
              −
            </button>
            <input
              aria-label={`Cantidad ${p.name}`}
              className="input"
              type="number"
              min="0"
              max={available(p)}
              step="1"
              value={cart[p.id]}
              disabled={busy}
              onChange={(e) => setQuantity(p, Number(e.target.value))}
            />
            <button
              type="button"
              aria-label={`Sumar uno de ${p.name}`}
              disabled={busy || cart[p.id] >= available(p)}
              onClick={() => setQuantity(p, cart[p.id] + 1)}
            >
              +
            </button>
          </div>
        ))}
        <strong className="pos-total">Total: {formatMoney(quote.appliedTotal)}</strong>
        {quote.promotionId && (
          <p className="record-help">
            Oferta aplicada: {quote.promotionName} · descuento {formatMoney(quote.discountAmount)}.
          </p>
        )}
        <div className="pos-methods" role="group" aria-label="Método de pago">
          {(
            [
              ["CASH", "Efectivo", Banknote],
              ["TRANSFER", "Transferencia", Landmark],
            ] as const
          ).map(([value, label, Icon]) => (
            <button
              type="button"
              key={value}
              aria-pressed={method === value}
              disabled={pending}
              onClick={() => setMethod(value)}
            >
              <Icon size={16} strokeWidth={1.75} aria-hidden="true" /> {label}
            </button>
          ))}
        </div>
        {method === "CASH" ? (
          <>
            <label className="form-field">
              <span>Paga con Q (opcional)</span>
              <input
                className="input"
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={tendered}
                onChange={(e) => setTendered(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.preventDefault();
                }}
              />
            </label>
            {items.length > 0 && (
              <div className="chips" role="group" aria-label="Montos rápidos">
                <button type="button" className="chip" onClick={() => setTendered(quote.appliedTotal)}>
                  Exacto
                </button>
                {[50, 100, 200]
                  .filter((v) => v * 100 > Math.round(Number(quote.appliedTotal) * 100))
                  .map((v) => (
                    <button type="button" key={v} className="chip" onClick={() => setTendered(String(v))}>
                      {formatMoney(v)}
                    </button>
                  ))}
              </div>
            )}
            {change !== null && items.length > 0 && (
              <p className={change < 0 ? "form-error" : "pos-change"} role="status">
                {change < 0 ? `Faltan ${formatMoney(-change / 100)}` : `Vuelto: ${formatMoney(change / 100)}`}
              </p>
            )}
            <label className="record-checkbox">
              <input type="checkbox" name="received" required disabled={pending} />
              Confirmo haber recibido el efectivo indicado.
            </label>
          </>
        ) : (
          <>
            <p className="record-help">
              Se reservan las unidades hasta que ADMIN apruebe. No entregues los productos antes.
            </p>
            <label className="form-field">
              <span>Referencia</span>
              <input className="input" name="reference" required minLength={3} maxLength={120} disabled={pending} />
            </label>
            <label className="form-field">
              <span>Comprobante PNG, JPG o WebP (máximo 2 MB)</span>
              <input
                className="input"
                name="evidence"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                required
                disabled={pending}
              />
            </label>
          </>
        )}
        {method === "CASH" && !shiftOpen && <CashShiftNotice />}
        <ActionError state={state} />
        <Button
          className="pos-submit"
          disabled={
            busy ||
            !items.length ||
            (method === "CASH" && !shiftOpen) ||
            // Si se anotó lo entregado y no alcanza, no se confirma un cobro incompleto.
            (method === "CASH" && change !== null && change < 0)
          }
        >
          {pending ? "Registrando…" : method === "CASH" ? "Confirmar venta" : "Registrar transferencia pendiente"}
        </Button>
      </div>
    </form>
  );
}
