"use client";

import { useActionState, useState } from "react";
import { operationAction } from "@/app/(workspace)/operations";
import { Button } from "@/components/ui/button";
import { ActionError } from "@/components/action-error";

type Target = { id: string; label: string };
type PromotionItem = { productId: string | null; planId: string | null; quantity: number };
type Promotion = {
  id: string;
  version: number;
  name: string;
  kind: "PERCENT" | "AMOUNT" | "COMBO";
  value: string;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
  items: PromotionItem[];
};
type ItemRow = { targetId: string; quantity: number };

export function PromotionForm({
  products,
  plans,
  requestKey,
  promotion,
}: {
  products: Target[];
  plans: Target[];
  requestKey: string;
  promotion?: Promotion;
}) {
  const [state, action, pending] = useActionState(operationAction, {});
  const [targetKind, setTargetKind] = useState<"product" | "plan">(promotion?.items[0]?.planId ? "plan" : "product");
  const [rows, setRows] = useState<ItemRow[]>(
    promotion?.items.map((item) => ({
      targetId: item.productId ?? item.planId ?? "",
      quantity: item.quantity,
    })) ?? [{ targetId: "", quantity: 1 }],
  );
  const targets = targetKind === "product" ? products : plans;
  const itemData = rows
    .filter((row) => row.targetId)
    .map((row) => ({
      ...(targetKind === "product" ? { productId: row.targetId } : { planId: row.targetId }),
      quantity: row.quantity,
    }));
  const updateRow = (index: number, patch: Partial<ItemRow>) =>
    setRows((current) => current.map((row, rowIndex) => (rowIndex === index ? { ...row, ...patch } : row)));

  return (
    <form action={action} className="record-form">
      <input type="hidden" name="operation" value="promotion" />
      <input type="hidden" name="requestKey" value={requestKey} />
      <input type="hidden" name="items" value={JSON.stringify(itemData)} />
      {promotion && (
        <>
          <input type="hidden" name="id" value={promotion.id} />
          <input type="hidden" name="version" value={promotion.version} />
        </>
      )}
      <div className="record-fields">
        <label className="form-field">
          <span>Nombre</span>
          <input className="input" name="name" defaultValue={promotion?.name} maxLength={120} required />
        </label>
        <label className="form-field">
          <span>Tipo</span>
          <select className="input" name="kind" defaultValue={promotion?.kind ?? "PERCENT"}>
            <option value="PERCENT">Porcentaje</option>
            <option value="AMOUNT">Descuento fijo</option>
            <option value="COMBO">Precio fijo de combo</option>
          </select>
        </label>
        <label className="form-field">
          <span>Valor (GTQ o porcentaje)</span>
          <input
            className="input"
            name="value"
            type="number"
            min="0"
            max="10000000000"
            step="0.01"
            defaultValue={promotion?.value ?? "10.00"}
            required
          />
        </label>
        <label className="form-field">
          <span>Válida desde (hora Guatemala)</span>
          <input className="input" name="startsAt" type="datetime-local" defaultValue={promotion?.startsAt} required />
        </label>
        <label className="form-field">
          <span>Válida hasta (hora Guatemala)</span>
          <input className="input" name="endsAt" type="datetime-local" defaultValue={promotion?.endsAt} required />
        </label>
        <label className="record-checkbox">
          <input type="checkbox" name="isActive" defaultChecked={promotion?.isActive ?? true} />
          <span>Activa</span>
        </label>
        <label className="form-field">
          <span>Aplicar a</span>
          <select
            className="input"
            value={targetKind}
            disabled={!!promotion}
            onChange={(event) => {
              const nextKind = event.target.value;
              if (nextKind === "product" || nextKind === "plan") {
                setTargetKind(nextKind);
                setRows([{ targetId: "", quantity: 1 }]);
              }
            }}
          >
            <option value="product">Productos</option>
            <option value="plan">Un plan de membresía</option>
          </select>
        </label>
      </div>
      <div className="record-fields">
        {rows.map((row, index) => (
          <div className="form-field" key={index}>
            <label>
              <span>{targetKind === "product" ? "Producto" : "Plan"}</span>
              <select
                className="input"
                value={row.targetId}
                required
                onChange={(event) => updateRow(index, { targetId: event.target.value })}
              >
                <option value="">Selecciona…</option>
                {targets.map((target) => (
                  <option key={target.id} value={target.id}>
                    {target.label}
                  </option>
                ))}
              </select>
            </label>
            {targetKind === "product" && (
              <label>
                <span>Unidades requeridas</span>
                <input
                  className="input"
                  type="number"
                  min="1"
                  max="10000"
                  step="1"
                  value={row.quantity}
                  required
                  onChange={(event) =>
                    updateRow(index, { quantity: Math.max(1, Math.min(10000, Number(event.target.value) || 1)) })
                  }
                />
              </label>
            )}
            {rows.length > 1 && (
              <Button
                type="button"
                variant="outline"
                onClick={() => setRows((current) => current.filter((_, rowIndex) => rowIndex !== index))}
              >
                Quitar
              </Button>
            )}
          </div>
        ))}
      </div>
      {targetKind === "product" && (
        <Button
          type="button"
          variant="outline"
          disabled={rows.length >= 50}
          onClick={() => setRows((current) => [...current, { targetId: "", quantity: 1 }])}
        >
          Agregar producto al combo
        </Button>
      )}
      <p className="record-help">
        Solo se aplica la mejor oferta vigente. No se combinan promociones; el precio final se recalcula en el servidor.
      </p>
      <ActionError state={state} />
      <Button disabled={pending || !targets.length}>
        {pending ? "Guardando…" : promotion ? "Guardar cambios" : "Crear promoción"}
      </Button>
    </form>
  );
}
