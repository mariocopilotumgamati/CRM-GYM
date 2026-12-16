"use client";
import { useActionState, useRef, useState } from "react";
import { operationAction } from "@/app/(workspace)/operations";
import { ProductScanner } from "@/components/product-scanner";
import { Button } from "@/components/ui/button";
import type { ScannedProduct } from "@/lib/product-barcode";
import { ActionError } from "@/components/action-error";

export function InventoryScanner() {
  const [state, action, pending] = useActionState(operationAction, {});
  const [selection, setSelection] = useState<{ product: ScannedProduct; quantity: number; requestKey: string } | null>(
    null,
  );
  const current = useRef(selection);
  const [direction, setDirection] = useState(1);
  const [scanning, setScanning] = useState(false);
  function update(next: typeof selection) {
    current.current = next;
    setSelection(next);
  }
  function scanned(product: ScannedProduct) {
    const old = current.current;
    if (old && old.product.id !== product.id)
      throw new Error(`Termina o descarta el ajuste de ${old.product.name} antes de escanear otro producto.`);
    const quantity = (old?.quantity ?? 0) + 1;
    if (quantity > 1000000) throw new Error("La cantidad máxima por ajuste es 1,000,000.");
    update({ product, quantity, requestKey: old?.requestKey ?? crypto.randomUUID() });
    return `${product.name}: ${quantity} unidades preparadas para ajustar.`;
  }
  return (
    <section className="card record-card">
      <h2>Ajustar existencias con lector</h2>
      <ProductScanner purpose="stock" onProduct={scanned} onBusy={setScanning} disabled={pending} />
      {selection && (
        <form action={action} className="record-form" key={selection.product.id}>
          <p>
            {selection.product.name} · SKU {selection.product.sku} · Disponible {selection.product.stock}
            {!selection.product.isActive && " · Inactivo"}
          </p>
          <input type="hidden" name="operation" value="stock" />
          <input type="hidden" name="productId" value={selection.product.id} />
          <input type="hidden" name="requestKey" value={selection.requestKey} />
          <input type="hidden" name="delta" value={selection.quantity * direction} />
          <label>
            Tipo de ajuste
            <select
              className="input"
              value={direction}
              disabled={pending || scanning}
              onChange={(e) => setDirection(Number(e.target.value))}
            >
              <option value={1}>Entrada</option>
              <option value={-1}>Salida</option>
            </select>
          </label>
          <label>
            Unidades a ajustar
            <input
              className="input"
              type="number"
              required
              min="1"
              max="1000000"
              step="1"
              value={selection.quantity}
              disabled={pending || scanning}
              onChange={(e) =>
                update({
                  ...selection,
                  quantity: Math.max(1, Math.min(1000000, Math.trunc(Number(e.target.value) || 1))),
                })
              }
            />
          </label>
          <label>
            Motivo del ajuste
            <input className="input" name="reason" minLength={10} maxLength={500} required disabled={pending} />
          </label>
          <ActionError state={state} />
          <Button disabled={pending || scanning}>Registrar movimiento escaneado</Button>
          <Button
            type="button"
            variant="outline"
            disabled={pending || scanning}
            onClick={() => {
              update(null);
              setDirection(1);
            }}
          >
            Descartar ajuste
          </Button>
        </form>
      )}
    </section>
  );
}
