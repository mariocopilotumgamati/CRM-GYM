"use client";

import { useActionState, useState } from "react";
import { operationAction } from "@/app/(workspace)/operations";
import { Button } from "@/components/ui/button";
import { bestPromotionQuote, type PromotionOffer } from "@/lib/promotion-rules";
import { ActionError } from "@/components/action-error";
import { formatMoney } from "@/lib/format";

type Plan = { id: string; name: string; durationDays: number; price: string };

export function MembershipRequestForm({
  customerId,
  requestKey,
  startDate,
  plans,
  promotions,
}: {
  customerId: string;
  requestKey: string;
  startDate: string;
  plans: Plan[];
  promotions: PromotionOffer[];
}) {
  const [state, action, pending] = useActionState(operationAction, {});
  const [planId, setPlanId] = useState(plans[0]?.id ?? "");
  const plan = plans.find((candidate) => candidate.id === planId);
  const quote = plan
    ? bestPromotionQuote([{ planId: plan.id, quantity: 1, unitPrice: plan.price }], promotions)
    : undefined;

  return (
    <form action={action} className="record-form">
      <input type="hidden" name="operation" value="membership" />
      <input type="hidden" name="customerId" value={customerId} />
      <input type="hidden" name="requestKey" value={requestKey} />
      <input type="hidden" name="expectedTotal" value={quote?.appliedTotal ?? ""} />
      <input type="hidden" name="expectedPromotionId" value={quote?.promotionId ?? ""} />
      <div className="record-fields">
        <label className="form-field">
          <span>Plan</span>
          <select
            className="input"
            name="planId"
            value={planId}
            required
            disabled={pending}
            onChange={(event) => setPlanId(event.target.value)}
          >
            {plans.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} · {item.durationDays} días · {formatMoney(item.price)}
              </option>
            ))}
          </select>
        </label>
        <label className="form-field">
          <span>Fecha de inicio</span>
          <input className="input" name="startDate" type="date" defaultValue={startDate} required disabled={pending} />
        </label>
      </div>
      {plan && quote && (
        <p className="record-help">
          Precio lista {formatMoney(plan.price)}
          {quote.promotionId ? ` · ${quote.promotionName} · descuento Q ${quote.discountAmount}` : ""} · Total a cobrar
          {formatMoney(quote.appliedTotal)}. El servidor recalcula el precio y pide revisión si la oferta cambia.
        </p>
      )}
      <ActionError state={state} />
      <Button disabled={pending || !plan}>{pending ? "Guardando…" : "Crear solicitud"}</Button>
    </form>
  );
}
