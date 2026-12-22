"use client";
import { useActionState, useState } from "react";
import { paymentAction } from "@/app/(workspace)/pagos/actions";
import { Button } from "@/components/ui/button";
import { CashShiftNotice } from "@/components/cash-shift-notice";
import { formatMoney } from "@/lib/format";
export function PaymentForm({
  membershipId,
  requestKey,
  amount,
  shiftOpen = true,
}: {
  membershipId: string;
  requestKey: string;
  amount: string;
  shiftOpen?: boolean;
}) {
  const [state, action, pending] = useActionState(paymentAction, {});
  const [method, setMethod] = useState("CASH");
  return (
    <form action={action} className="record-form">
      <input type="hidden" name="membershipId" value={membershipId} />
      <input type="hidden" name="requestKey" value={requestKey} />
      <p>
        Total contratado: <strong>{formatMoney(amount)}</strong>
      </p>
      <label className="form-field">
        Método
        <select
          className="input"
          name="method"
          aria-label="Método"
          value={method}
          onChange={(e) => setMethod(e.target.value)}
          disabled={pending}
        >
          <option value="CASH">Efectivo recibido</option>
          <option value="TRANSFER">Transferencia pendiente de revisión</option>
        </select>
      </label>
      {method === "TRANSFER" && (
        <>
          <label className="form-field">
            Referencia bancaria
            <input className="input" name="reference" required minLength={3} maxLength={120} />
          </label>
          <label className="form-field">
            Comprobante (PNG, JPG o WebP, máximo 2 MB)
            <input className="input" type="file" name="evidence" accept="image/png,image/jpeg,image/webp" required />
          </label>
          <p className="record-help">
            El comprobante no demuestra por sí solo la recepción del dinero. ADMIN debe verificar la cuenta bancaria.
          </p>
        </>
      )}
      <label className="record-checkbox">
        <input type="checkbox" required />
        Confirmo los datos y, si es efectivo, que recibí el importe indicado.
      </label>
      {method === "CASH" && !shiftOpen && <CashShiftNotice />}
      {state.error && (
        <p className="form-error" role="alert">
          {state.error}
        </p>
      )}
      <Button disabled={pending || (method === "CASH" && !shiftOpen)}>
        {pending ? "Guardando…" : "Registrar pago"}
      </Button>
    </form>
  );
}
export function PaymentDecision({ id }: { id: string }) {
  const [state, action, pending] = useActionState(paymentAction, {});
  return (
    <form action={action} className="record-form">
      <input type="hidden" name="operation" value="decision" />
      <input type="hidden" name="id" value={id} />
      <label className="form-field">
        Decisión
        <select className="input" name="decision">
          <option value="CONFIRMED">Confirmar dinero recibido</option>
          <option value="REJECTED">Rechazar transferencia</option>
        </select>
      </label>
      <label className="form-field">
        Motivo (obligatorio al rechazar)
        <textarea className="input" name="reason" maxLength={500} />
      </label>
      <label className="record-checkbox">
        <input type="checkbox" required />
        Verifiqué la operación en la cuenta bancaria.
      </label>
      {state.error && (
        <p className="form-error" role="alert">
          {state.error}
        </p>
      )}
      <Button disabled={pending}>{pending ? "Guardando…" : "Guardar decisión"}</Button>
    </form>
  );
}
