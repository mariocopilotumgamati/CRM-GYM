"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { Banknote, Check, Landmark, Plus, Receipt, X } from "lucide-react";
import { toast } from "sonner";
import { operationAction } from "@/app/(workspace)/operations";
import { Button } from "@/components/ui/button";
import { ActionError } from "@/components/action-error";
import { formatMoney } from "@/lib/format";
import { useUnsavedChanges } from "@/lib/use-unsaved-changes";

type Props = { requestKey: string; today: string; categories: string[] };
const FLAG = "expense-submitted";

/** Panel para registrar un gasto pagado con los mismos campos y la misma acción de siempre. */
export function ExpenseDrawer({ requestKey, today, categories }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  useUnsavedChanges(formRef);
  const id = useId();
  const [state, action, pending] = useActionState(operationAction, {});
  const [values, setValues] = useState({ category: "", description: "", amount: "", paidAt: today });
  const [method, setMethod] = useState<"CASH" | "TRANSFER">("CASH");
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const set = (key: keyof typeof values) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setValues((v) => ({ ...v, [key]: event.target.value }));
  const touch = (key: string) => () => setTouched((t) => ({ ...t, [key]: true }));
  const amount = Number(values.amount);
  const errors = {
    category: values.category.trim() ? "" : "Elige o escribe una categoría.",
    description: values.description.trim().length >= 3 ? "" : "Describe el gasto (mínimo 3 caracteres).",
    amount:
      /^\d{1,8}(\.\d{1,2})?$/.test(values.amount) && amount > 0 ? "" : "Importe mayor que cero, hasta dos decimales.",
    paidAt: values.paidAt && values.paidAt <= today ? "" : "La fecha no puede ser futura.",
  };
  const invalid = Object.values(errors).some(Boolean);
  const show = (key: keyof typeof errors) => (touched[key] ? errors[key] : "");

  useEffect(() => {
    try {
      if (sessionStorage.getItem(FLAG)) {
        sessionStorage.removeItem(FLAG);
        toast.success("Gasto registrado");
      }
    } catch {
      /* sin almacenamiento */
    }
  }, []);
  useEffect(() => {
    if (state.error) {
      try {
        sessionStorage.removeItem(FLAG);
      } catch {
        /* nada */
      }
    }
  }, [state.error]);

  return (
    <>
      <Button type="button" onClick={() => dialog.current?.showModal()}>
        <Plus size={16} strokeWidth={1.75} aria-hidden="true" />
        Nuevo gasto
      </Button>
      <dialog
        ref={dialog}
        className="drawer drawer-narrow"
        aria-labelledby={`${id}-title`}
        onClick={(event) => {
          if (event.target === dialog.current) dialog.current?.close();
        }}
      >
        <form
          ref={formRef}
          action={action}
          className="drawer-form"
          noValidate
          onSubmit={(event) => {
            setTouched({ category: true, description: true, amount: true, paidAt: true });
            if (invalid) {
              event.preventDefault();
              return;
            }
            try {
              sessionStorage.setItem(FLAG, "1");
            } catch {
              /* nada */
            }
          }}
        >
          <input type="hidden" name="operation" value="expense" />
          <input type="hidden" name="requestKey" value={requestKey} />
          <input type="hidden" name="method" value={method} />
          <header className="drawer-header">
            <span className="quick-entry-icon">
              <Receipt size={20} aria-hidden="true" />
            </span>
            <div>
              <h2 id={`${id}-title`}>Registrar gasto pagado</h2>
              <p>Clasifica el gasto; no retira ni reintegra efectivo de la caja.</p>
            </div>
            <button
              type="button"
              className="drawer-close"
              onClick={() => dialog.current?.close()}
              aria-label="Cerrar panel"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </header>
          <div className="drawer-scroll">
            <div className="field">
              <span>Categoría</span>
              <input
                className="input"
                name="category"
                aria-label="Categoría"
                maxLength={80}
                placeholder="Ej. Servicios"
                value={values.category}
                onChange={set("category")}
                onBlur={touch("category")}
                aria-invalid={!!show("category")}
              />
              {show("category") && <small className="field-error">{show("category")}</small>}
              <div className="chips" role="group" aria-label="Categorías sugeridas">
                {categories.map((c) => (
                  <button
                    type="button"
                    key={c}
                    className="chip"
                    aria-pressed={values.category === c}
                    onClick={() => {
                      setValues((v) => ({ ...v, category: c }));
                      setTouched((t) => ({ ...t, category: true }));
                    }}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
            <label className="field">
              <span>Descripción</span>
              <input
                className="input"
                name="description"
                aria-label="Descripción"
                maxLength={500}
                placeholder="Ej. Recibo de luz de diciembre"
                value={values.description}
                onChange={set("description")}
                onBlur={touch("description")}
                aria-invalid={!!show("description")}
              />
              {show("description") && <small className="field-error">{show("description")}</small>}
            </label>
            <div className="field-row">
              <label className="field">
                <span>Importe GTQ</span>
                <span className="input-group">
                  <i aria-hidden="true">Q</i>
                  <input
                    className="input"
                    name="amount"
                    aria-label="Importe GTQ"
                    inputMode="decimal"
                    maxLength={11}
                    placeholder="0.00"
                    value={values.amount}
                    onChange={set("amount")}
                    onBlur={touch("amount")}
                    aria-invalid={!!show("amount")}
                  />
                </span>
                {show("amount") && <small className="field-error">{show("amount")}</small>}
              </label>
              <label className="field">
                <span>Fecha de pago</span>
                <input
                  className="input"
                  name="paidAt"
                  aria-label="Fecha de pago"
                  type="date"
                  max={today}
                  value={values.paidAt}
                  onChange={set("paidAt")}
                  onBlur={touch("paidAt")}
                  aria-invalid={!!show("paidAt")}
                />
                {show("paidAt") && <small className="field-error">{show("paidAt")}</small>}
              </label>
            </div>
            <div className="field">
              <span>Método de pago</span>
              <div className="chips" role="group" aria-label="Método de pago">
                <button
                  type="button"
                  className="chip"
                  aria-pressed={method === "CASH"}
                  onClick={() => setMethod("CASH")}
                >
                  <Banknote size={14} aria-hidden="true" /> Efectivo
                </button>
                <button
                  type="button"
                  className="chip"
                  aria-pressed={method === "TRANSFER"}
                  onClick={() => setMethod("TRANSFER")}
                >
                  <Landmark size={14} aria-hidden="true" /> Transferencia
                </button>
              </div>
            </div>
            {amount > 0 && !errors.amount && (
              <p className="margin-note" aria-live="polite">
                <Check size={14} aria-hidden="true" /> Se registrará <strong>{formatMoney(amount)}</strong> en{" "}
                {values.category.trim() || "…"} · {method === "CASH" ? "efectivo" : "transferencia"}.
              </p>
            )}
          </div>
          <footer className="drawer-footer">
            <ActionError state={state} />
            <Button type="button" variant="outline" onClick={() => dialog.current?.close()}>
              Cancelar
            </Button>
            <Button className="quick-entry-submit" disabled={pending} type="submit">
              {pending ? "Guardando…" : "Registrar gasto"}
            </Button>
          </footer>
        </form>
      </dialog>
    </>
  );
}
