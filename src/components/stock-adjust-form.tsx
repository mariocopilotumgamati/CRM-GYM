"use client";
import { useActionState, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { operationAction } from "@/app/(workspace)/operations";
import { Button } from "@/components/ui/button";
import { ActionError } from "@/components/action-error";

const reasons = [
  "Reposición de proveedor",
  "Conteo físico del inventario",
  "Producto dañado o vencido",
  "Consumo interno",
];
const steps = [-5, -1, 1, 5, 10];

/** Ajuste de existencias rápido: botones −/+, atajos de cantidad y motivos frecuentes. Registra con la operación `stock`. */
export function StockAdjustForm({
  productId,
  requestKey,
  stock,
}: {
  productId: string;
  requestKey: string;
  stock: number;
}) {
  const [state, action, pending] = useActionState(operationAction, {});
  const [delta, setDelta] = useState("");
  const [reason, setReason] = useState("");
  const change = Number(delta);
  const valid = Number.isInteger(change) && change !== 0 && reason.trim().length >= 10;
  const next = Number.isInteger(change) ? stock + change : stock;
  const bump = (by: number) => setDelta(String((Number.isInteger(change) ? change : 0) + by));
  return (
    <form action={action} className="stock-adjust">
      <input type="hidden" name="operation" value="stock" />
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="requestKey" value={requestKey} />
      <div className="stock-stepper">
        <Button type="button" variant="outline" size="icon" aria-label="Restar una unidad" onClick={() => bump(-1)}>
          <Minus size={16} aria-hidden="true" />
        </Button>
        <label className="stock-delta">
          <span className="sr-only">Cantidad (+ entrada / − salida)</span>
          <input
            className="input"
            name="delta"
            type="number"
            inputMode="numeric"
            required
            min={-1000000}
            max={1000000}
            placeholder="0"
            value={delta}
            onChange={(event) => setDelta(event.target.value)}
          />
        </label>
        <Button type="button" variant="outline" size="icon" aria-label="Sumar una unidad" onClick={() => bump(1)}>
          <Plus size={16} aria-hidden="true" />
        </Button>
        <p className="stock-result" aria-live="polite">
          Stock físico: <strong>{stock}</strong>
          {Number.isInteger(change) && change !== 0 && (
            <>
              {" "}
              → <strong className={next < 0 ? "is-negative" : undefined}>{next}</strong>
            </>
          )}
        </p>
      </div>
      <div className="chips" role="group" aria-label="Atajos de cantidad">
        {steps.map((step) => (
          <button key={step} type="button" className="chip" onClick={() => bump(step)}>
            {step > 0 ? `+${step}` : step}
          </button>
        ))}
      </div>
      <label className="form-field">
        <span>Motivo (mínimo 10 caracteres)</span>
        <input
          className="input"
          name="reason"
          required
          maxLength={500}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </label>
      <div className="chips" role="group" aria-label="Motivos frecuentes">
        {reasons.map((item) => (
          <button
            key={item}
            type="button"
            className="chip"
            aria-pressed={reason === item}
            onClick={() => setReason(item)}
          >
            {item}
          </button>
        ))}
      </div>
      <ActionError state={state} />
      <Button type="submit" isLoading={pending} disabled={!valid && !pending}>
        Registrar movimiento
      </Button>
    </form>
  );
}
