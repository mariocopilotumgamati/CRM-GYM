"use client";
import { useActionState, useState } from "react";
import { operationAction } from "@/app/(workspace)/operations";
import { Button } from "@/components/ui/button";
import { ActionError } from "@/components/action-error";
import { formatMoney } from "@/lib/format";

type Item = { id: string; name: string; price: string; available: number };
export function CompensationForm({
  source,
  sourceId,
  original,
  remaining,
  method,
  revision,
  requestKey,
  items,
}: {
  source: "MEMBERSHIP" | "SALE";
  sourceId: string;
  original: string;
  remaining: string;
  method: string;
  revision: number;
  requestKey: string;
  items: Item[];
}) {
  const [state, action, pending] = useActionState(operationAction, {});
  const [kind, setKind] = useState("REFUND");
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const selected = items
    .filter((i) => quantities[i.id] > 0)
    .map((i) => ({ saleItemId: i.id, quantity: quantities[i.id] }));
  const cents = items.reduce(
    (sum, i) => sum + BigInt(i.price.replace(".", "")) * BigInt(quantities[i.id] || 0),
    BigInt(0),
  );
  const productAmount = `${cents / BigInt(100)}.${String(cents % BigInt(100)).padStart(2, "0")}`;
  return (
    <form action={action} className="record-form">
      <input type="hidden" name="operation" value="compensation" />
      <input type="hidden" name="source" value={source} />
      <input type="hidden" name="sourceId" value={sourceId} />
      <input type="hidden" name="revision" value={revision} />
      <input type="hidden" name="requestKey" value={requestKey} />
      <input type="hidden" name="items" value={JSON.stringify(kind === "VOID" ? [] : selected)} />
      <label>
        Operación
        <select
          aria-label="Operación compensatoria"
          className="input"
          name="kind"
          value={kind}
          disabled={pending}
          onChange={(e) => setKind(e.target.value)}
        >
          <option value="REFUND">Devolución parcial o total</option>
          {revision === 0 && <option value="VOID">Anulación total</option>}
        </select>
      </label>
      {kind === "VOID" ? (
        <>
          <input type="hidden" name="amount" value={original} />
          <p>Anulación total: {formatMoney(original)}. El cobro original se conserva.</p>
        </>
      ) : source === "MEMBERSHIP" ? (
        <label>
          Importe a devolver Q
          <input
            className="input"
            name="amount"
            inputMode="decimal"
            pattern="[0-9]+(\.[0-9]{1,2})?"
            required
            defaultValue={remaining}
            disabled={pending}
          />
        </label>
      ) : (
        <>
          {items
            .filter((i) => i.available > 0)
            .map((i) => (
              <label key={i.id}>
                Devolver {i.name} · {formatMoney(i.price)} c/u · máximo {i.available}
                <input
                  aria-label={`Devolver ${i.name}`}
                  className="input"
                  type="number"
                  min={0}
                  max={i.available}
                  step={1}
                  value={quantities[i.id] || 0}
                  disabled={pending}
                  onChange={(e) =>
                    setQuantities({
                      ...quantities,
                      [i.id]: Math.max(0, Math.min(i.available, Math.trunc(Number(e.target.value) || 0))),
                    })
                  }
                />
              </label>
            ))}
          <input type="hidden" name="amount" value={productAmount} />
          <p>Reintegro calculado con precios originales: {formatMoney(productAmount)}</p>
        </>
      )}
      {source === "SALE" && (
        <label className="record-checkbox">
          <input type="checkbox" name="restock" required={kind === "VOID"} disabled={pending} />
          Unidades recuperadas en estado vendible: reponer inventario
          {kind === "VOID" ? " (obligatorio para anular)" : ". Sin marcar: no reponer"}.
        </label>
      )}
      {source === "MEMBERSHIP" && (
        <p>Devolución parcial: conserva fechas y acceso. Total o anulación: cancela la membresía y su acceso.</p>
      )}
      <label>
        Motivo de compensación
        <input className="input" name="reason" minLength={10} maxLength={500} required disabled={pending} />
      </label>
      {method === "TRANSFER" ? (
        <label>
          Referencia del reintegro bancario
          <input className="input" name="reference" minLength={3} maxLength={120} required disabled={pending} />
        </label>
      ) : (
        <p>
          Salida del turno ADMIN abierto actual, con saldo suficiente. No modifica el turno ni el cierre del cobro
          original.
        </p>
      )}
      <label className="record-checkbox">
        <input name="acknowledged" type="checkbox" required disabled={pending} />
        Confirmo el reintegro realizado por el método original y las unidades indicadas; no es una solicitud ni un envío
        automático.
      </label>
      <ActionError state={state} />
      <Button disabled={pending || (source === "SALE" && kind !== "VOID" && !selected.length)}>
        {pending ? "Guardando…" : "Registrar compensación"}
      </Button>
    </form>
  );
}
