"use client";
import { useActionState, useState } from "react";
import { operationAction } from "@/app/(workspace)/operations";
import { Button } from "@/components/ui/button";
type Product = { id: string; sku: string; name: string; price: string; stock: number; version: number };
export function SaleForm({ products, requestKey }: { products: Product[]; requestKey: string }) {
  const [state, action, pending] = useActionState(operationAction, {});
  const [method, setMethod] = useState("CASH");
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<Record<string, number>>({});
  const items = products.filter(p => cart[p.id] > 0).map(p => ({ productId: p.id, quantity: cart[p.id], version: p.version }));
  const cents = products.reduce((sum, p) => sum + BigInt(p.price.replace(".", "")) * BigInt(cart[p.id] || 0), BigInt(0));
  const total = `${cents / BigInt(100)}.${String(cents % BigInt(100)).padStart(2, "0")}`;
  return <form action={action} className="record-form"><input type="hidden" name="operation" value="sale" /><input type="hidden" name="requestKey" value={requestKey} /><input type="hidden" name="items" value={JSON.stringify(items)} />
    <label>Buscar producto<input className="input" value={query} onChange={e => setQuery(e.target.value)} /></label>
    {products.filter(p => `${p.name} ${p.sku}`.toLowerCase().includes(query.toLowerCase()) || cart[p.id] > 0).map(p => <label className="form-field" key={p.id}>{p.name} · {p.sku} · Q {p.price} · disponibles {p.stock}<input aria-label={`Cantidad ${p.name}`} className="input" type="number" min="0" max={Math.min(10000,p.stock)} step="1" value={cart[p.id] || 0} disabled={pending} onChange={e => setCart({ ...cart, [p.id]: Math.max(0, Math.min(10000,p.stock,Math.trunc(Number(e.target.value)||0))) })} /></label>)}
    <strong>Total: Q {total}</strong><p className="record-help">El servidor confirma precios y existencias antes de cobrar. Si cambiaron, recarga y revisa el importe.</p>
    <label>Método<select aria-label="Método" className="input" name="method" value={method} disabled={pending} onChange={e=>setMethod(e.target.value)}><option value="CASH">Efectivo</option><option value="TRANSFER">Transferencia</option></select></label>
    {method === "CASH" ? <label className="record-checkbox"><input type="checkbox" name="received" required disabled={pending} />Confirmo haber recibido el efectivo indicado.</label> : <>
      <p>Se reservan las unidades hasta revisión ADMIN. No entregar productos antes de la aprobación. El rechazo libera la reserva; no vence automáticamente.</p>
      <label>Referencia<input className="input" name="reference" required minLength={3} maxLength={120} disabled={pending}/></label>
      <label>Comprobante PNG/JPEG (máximo 2 MB)<input className="input" name="evidence" type="file" accept="image/png,image/jpeg" required disabled={pending}/></label>
    </>}
    {state.error && <p className="form-error" role="alert">{state.error}</p>}<Button disabled={pending || !items.length}>{pending ? "Registrando…" : method === "CASH" ? "Confirmar venta" : "Registrar transferencia pendiente"}</Button>
  </form>;
}
