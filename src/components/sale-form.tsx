"use client";
import Image from "next/image";
import { useActionState, useRef, useState } from "react";
import { operationAction } from "@/app/(workspace)/operations";
import { Button } from "@/components/ui/button";
import { ProductScanner } from "@/components/product-scanner";
import type { ScannedProduct } from "@/lib/product-barcode";
import { bestPromotionQuote, type PromotionOffer } from "@/lib/promotion-rules";
type Product = { id: string; sku: string; name: string; price: string; stock: number; version: number; image?: string | null };
export function SaleForm({ products, promotions, requestKey }: { products: Product[]; promotions: PromotionOffer[]; requestKey: string }) {
  const [state, action, pending] = useActionState(operationAction, {});
  const [method, setMethod] = useState("CASH");
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<Record<string, number>>({});
  const cartRef = useRef(cart);
  const [catalog, setCatalog] = useState(products);
  const [scanning, setScanning] = useState(false);
  const [tendered, setTendered] = useState("");
  function changeCart(next:Record<string,number>) { cartRef.current=next;setCart(next); }
  function scanned(p:ScannedProduct) {
    const quantity=(cartRef.current[p.id]||0)+1;
    if(quantity>Math.min(10000,p.stock))throw new Error(`No hay más unidades disponibles de ${p.name}.`);
    if(!cartRef.current[p.id]&&Object.values(cartRef.current).filter(q=>q>0).length>=50)throw new Error("El carrito admite hasta 50 productos distintos.");
    setCatalog(current=>current.some(item=>item.id===p.id)?current.map(item=>item.id===p.id?p:item):[...current,p]);
    changeCart({...cartRef.current,[p.id]:quantity});
    return `${p.name}: ${quantity} en el carrito.`;
  }
  const items = catalog.filter(p => cart[p.id] > 0).map(p => ({ productId: p.id, quantity: cart[p.id], version: p.version }));
  const quote = bestPromotionQuote(items.map(item => {
    const product = catalog.find(candidate => candidate.id === item.productId)!;
    return { productId: product.id, quantity: item.quantity, unitPrice: product.price };
  }), promotions);
  const available = (p: Product) => Math.min(10000, p.stock);
  function setQuantity(p: Product, value: number) {
    if (value > 0 && !cartRef.current[p.id] && Object.values(cartRef.current).filter(q => q > 0).length >= 50) return;
    changeCart({ ...cartRef.current, [p.id]: Math.max(0, Math.min(available(p), Math.trunc(value || 0))) });
  }
  const shown = catalog.filter(p => `${p.name} ${p.sku}`.toLowerCase().includes(query.toLowerCase()));
  const inCart = catalog.filter(p => cart[p.id] > 0);
  // Solo ayuda para calcular el vuelto; el servidor confirma el total.
  const change = tendered ? Math.round(Number(tendered) * 100) - Math.round(Number(quote.appliedTotal) * 100) : null;
  const busy = pending || scanning;

  return <form action={action} className="pos"><input type="hidden" name="operation" value="sale" /><input type="hidden" name="requestKey" value={requestKey} /><input type="hidden" name="items" value={JSON.stringify(items)} /><input type="hidden" name="expectedTotal" value={quote.appliedTotal} /><input type="hidden" name="expectedPromotionId" value={quote.promotionId ?? ""} /><input type="hidden" name="method" value={method} />
    <div className="card pos-catalog">
      <ProductScanner purpose="sale" onProduct={scanned} onBusy={setScanning} disabled={pending} />
      <label className="form-field"><span>Buscar producto</span><input className="input" value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === "Enter") e.preventDefault(); }} /></label>
      <div className="pos-grid">
        {shown.map(p => <button type="button" key={p.id} className="pos-tile" disabled={busy || (cart[p.id] || 0) >= available(p)} aria-label={`Agregar ${p.name}`} onClick={() => setQuantity(p, (cartRef.current[p.id] || 0) + 1)}>
          {p.image ? <Image unoptimized src={p.image} width={120} height={96} alt="" /> : <span className="pos-placeholder" aria-hidden="true">{p.name.slice(0, 1).toUpperCase()}</span>}
          <strong>{p.name}</strong><span>Q {p.price}</span><small>{p.stock > 0 ? `${p.stock} disponibles` : "Agotado"}</small>
          {cart[p.id] > 0 && <b className="pos-badge">{cart[p.id]}</b>}
        </button>)}
      </div>
      {!shown.length && <p className="record-help">No hay productos para esta búsqueda.</p>}
    </div>
    <div className="card pos-cart">
      <h2>Carrito</h2>
      {!inCart.length && <p className="record-help">Aún no has agregado productos.</p>}
      {inCart.map(p => <div className="pos-line" key={p.id}>
        <span><strong>{p.name}</strong><small>Q {p.price} · {p.sku}</small></span>
        <button type="button" aria-label={`Quitar uno de ${p.name}`} disabled={busy} onClick={() => setQuantity(p, cart[p.id] - 1)}>−</button>
        <input aria-label={`Cantidad ${p.name}`} className="input" type="number" min="0" max={available(p)} step="1" value={cart[p.id]} disabled={busy} onChange={e => setQuantity(p, Number(e.target.value))} />
        <button type="button" aria-label={`Sumar uno de ${p.name}`} disabled={busy || cart[p.id] >= available(p)} onClick={() => setQuantity(p, cart[p.id] + 1)}>+</button>
      </div>)}
      <strong className="pos-total">Total: Q {quote.appliedTotal}</strong>
      {quote.promotionId && <p className="record-help">Oferta aplicada: {quote.promotionName} · descuento Q {quote.discountAmount}.</p>}
      <div className="pos-methods" role="group" aria-label="Método de pago">
        {([["CASH", "Efectivo"], ["TRANSFER", "Transferencia"]] as const).map(([value, label]) => <button type="button" key={value} aria-pressed={method === value} disabled={pending} onClick={() => setMethod(value)}>{label}</button>)}
      </div>
      {method === "CASH" ? <>
        <label className="form-field"><span>Paga con Q (opcional)</span><input className="input" type="number" min="0" step="0.01" inputMode="decimal" value={tendered} onChange={e => setTendered(e.target.value)} onKeyDown={e => { if (e.key === "Enter") e.preventDefault(); }} /></label>
        {change !== null && items.length > 0 && <p className={change < 0 ? "form-error" : "pos-change"} role="status">{change < 0 ? `Faltan Q ${(-change / 100).toFixed(2)}` : `Vuelto: Q ${(change / 100).toFixed(2)}`}</p>}
        <label className="record-checkbox"><input type="checkbox" name="received" required disabled={pending} />Confirmo haber recibido el efectivo indicado.</label>
      </> : <>
        <p className="record-help">Se reservan las unidades hasta que ADMIN apruebe. No entregues los productos antes.</p>
        <label className="form-field"><span>Referencia</span><input className="input" name="reference" required minLength={3} maxLength={120} disabled={pending} /></label>
        <label className="form-field"><span>Comprobante PNG/JPEG (máximo 2 MB)</span><input className="input" name="evidence" type="file" accept="image/png,image/jpeg" required disabled={pending} /></label>
      </>}
      {state.error && <p className="form-error" role="alert">{state.error}</p>}
      <Button className="pos-submit" disabled={busy || !items.length}>{pending ? "Registrando…" : method === "CASH" ? "Confirmar venta" : "Registrar transferencia pendiente"}</Button>
    </div>
  </form>;
}
