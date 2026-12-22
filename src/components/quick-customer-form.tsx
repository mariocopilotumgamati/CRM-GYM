"use client";

import { useActionState, useRef, useState } from "react";
import { operationAction } from "@/app/(workspace)/operations";
import { Button } from "@/components/ui/button";
import { MessageCircle, Phone, UserRound } from "lucide-react";
import { bestPromotionQuote, type PromotionOffer } from "@/lib/promotion-rules";
import { ActionError } from "@/components/action-error";
import { CashShiftNotice } from "@/components/cash-shift-notice";
import { formatMoney } from "@/lib/format";
import { useUnsavedChanges } from "@/lib/use-unsaved-changes";

type Plan = { id: string; name: string; durationDays: number; price: string };
type Props = {
  plans: Plan[];
  promotions: PromotionOffer[];
  startDate: string;
  requestKey: string;
  paymentKey: string;
  customer?: { id: string; name: string };
  /** Sin turno abierto no se puede cobrar en efectivo. */
  shiftOpen?: boolean;
};

/** Alta o renovación con cobro en una sola pantalla. Sin plan, solo registra al cliente. */
export function QuickCustomerForm({
  plans,
  promotions,
  startDate,
  requestKey,
  paymentKey,
  customer,
  shiftOpen = true,
}: Props) {
  const [state, action, pending] = useActionState(operationAction, {});
  const formRef = useRef<HTMLFormElement>(null);
  useUnsavedChanges(formRef);
  const [planId, setPlanId] = useState(customer ? (plans[0]?.id ?? "") : "");
  const [method, setMethod] = useState<"CASH" | "TRANSFER">("CASH");
  const [fields, setFields] = useState({ firstName: "", lastName: "", phone: "", whatsapp: "" });
  const plan = plans.find((p) => p.id === planId);
  const quote = plan
    ? bestPromotionQuote([{ planId: plan.id, quantity: 1, unitPrice: plan.price }], promotions)
    : undefined;
  const field = (name: keyof typeof fields) => ({
    name,
    value: fields[name],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setFields((current) => ({ ...current, [name]: e.target.value })),
  });

  return (
    <form ref={formRef} action={action} className="quick-entry-form">
      <input type="hidden" name="operation" value={plan ? "enroll" : "customer"} />
      {customer ? (
        <input type="hidden" name="customerId" value={customer.id} />
      ) : (
        <>
          <h2 className="step-title">
            <b>1</b> Datos del socio
          </h2>
          <div className="quick-entry-grid">
            <label className="form-field">
              <span>Primer nombre</span>
              <span className="input-group">
                <UserRound size={16} aria-hidden="true" />
                <input className="input" {...field("firstName")} required maxLength={80} autoComplete="given-name" />
              </span>
            </label>
            <label className="form-field">
              <span>Primer apellido</span>
              <span className="input-group">
                <UserRound size={16} aria-hidden="true" />
                <input className="input" {...field("lastName")} required maxLength={80} autoComplete="family-name" />
              </span>
            </label>
            <label className="form-field">
              <span>Teléfono</span>
              <span className="input-group">
                <Phone size={16} aria-hidden="true" />
                <input
                  className="input"
                  {...field("phone")}
                  type="tel"
                  autoComplete="off"
                  required
                  maxLength={20}
                  placeholder="5555-5555"
                />
              </span>
            </label>
            <label className="form-field">
              <span>WhatsApp (opcional)</span>
              <span className="input-group">
                <MessageCircle size={16} aria-hidden="true" />
                <input
                  className="input"
                  {...field("whatsapp")}
                  type="tel"
                  autoComplete="off"
                  maxLength={20}
                  placeholder="5555-5555"
                />
              </span>
            </label>
            <label className="quick-wide record-checkbox">
              <input type="checkbox" name="communicationConsent" /> Autoriza comunicaciones por WhatsApp
            </label>
            <label className="quick-wide record-checkbox">
              <input type="checkbox" name="allowDuplicate" /> Confirmar que no es un duplicado conocido
            </label>
          </div>
          <input type="hidden" name="middleName" value="" />
          <input type="hidden" name="secondLastName" value="" />
          <input type="hidden" name="birthDate" value="" />
          <input type="hidden" name="notes" value="" />
        </>
      )}

      <h2 className="step-title">
        <b>{customer ? 1 : 2}</b> Elige el plan
      </h2>
      <div className="plan-grid" role="group" aria-label="Planes">
        {plans.map((p) => (
          <button
            type="button"
            key={p.id}
            className="plan-tile"
            aria-pressed={planId === p.id}
            disabled={pending}
            onClick={() => setPlanId(p.id)}
          >
            <strong>{p.name}</strong>
            <span>{formatMoney(p.price)}</span>
            <small>
              {p.durationDays} {p.durationDays === 1 ? "día" : "días"}
            </small>
          </button>
        ))}
        {!customer && (
          <button
            type="button"
            className="plan-tile"
            aria-pressed={!planId}
            disabled={pending}
            onClick={() => setPlanId("")}
          >
            <strong>Solo registrar</strong>
            <small>Cobrar después</small>
          </button>
        )}
      </div>
      {!plans.length && <p className="info-note">El administrador debe crear un plan en Ajustes → Planes y precios.</p>}

      {plan && quote && (
        <>
          <input type="hidden" name="planId" value={plan.id} />
          <input type="hidden" name="requestKey" value={requestKey} />
          <input type="hidden" name="paymentKey" value={paymentKey} />
          <input type="hidden" name="method" value={method} />
          <input type="hidden" name="expectedTotal" value={quote.appliedTotal} />
          <input type="hidden" name="expectedPromotionId" value={quote.promotionId ?? ""} />
          <h2 className="step-title">
            <b>{customer ? 2 : 3}</b> Cobro
          </h2>
          <label className="form-field">
            <span>Fecha de inicio</span>
            <input
              className="input"
              name="startDate"
              type="date"
              defaultValue={startDate}
              required
              disabled={pending}
            />
          </label>
          <strong className="pos-total">Total: {formatMoney(quote.appliedTotal)}</strong>
          <div className="pos-methods" role="group" aria-label="Método de pago">
            {(
              [
                ["CASH", "Efectivo"],
                ["TRANSFER", "Transferencia"],
              ] as const
            ).map(([value, label]) => (
              <button
                type="button"
                key={value}
                aria-pressed={method === value}
                disabled={pending}
                onClick={() => setMethod(value)}
              >
                {label}
              </button>
            ))}
          </div>
          {method === "CASH" ? (
            <label className="record-checkbox">
              <input type="checkbox" name="received" required disabled={pending} />
              Confirmo haber recibido el efectivo indicado.
            </label>
          ) : (
            <>
              <p className="record-help">La membresía se activa cuando ADMIN aprueba la transferencia.</p>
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
        </>
      )}
      <ActionError state={state} />
      {plan && method === "CASH" && !shiftOpen && <CashShiftNotice />}
      <Button
        className="quick-entry-submit"
        disabled={pending || (!!customer && !plan) || (!!plan && method === "CASH" && !shiftOpen)}
        type="submit"
      >
        {pending ? "Guardando…" : !plan ? "Agregar cliente" : customer ? "Renovar y cobrar" : "Inscribir y cobrar"}
      </Button>
    </form>
  );
}
