"use client";

import { useActionState, useEffect, useState } from "react";
import { Check, Pencil, X } from "lucide-react";
import { toast } from "sonner";
import { operationAction } from "@/app/(workspace)/operations";

type Props = {
  operation: string; name: string; value: string; label: string; children?: React.ReactNode;
  /** Valores actuales del resto del registro: la acción existente guarda el registro completo. */
  hidden: Record<string, string>; type?: "text" | "number"; multiline?: boolean; maxLength?: number;
};
const FLAG = "inline-saved";

/** Edita un solo campo con la misma acción de servidor del formulario completo. */
export function InlineEdit({ operation, name, value, label, children, hidden, type = "text", multiline, maxLength }: Props) {
  const [editing, setEditing] = useState(false);
  const [state, action, pending] = useActionState(operationAction, {});
  useEffect(() => { try { if (sessionStorage.getItem(FLAG)) { sessionStorage.removeItem(FLAG); toast.success("Guardado"); } } catch { /* sin almacenamiento */ } }, []);
  if (!editing) return <span className="inline-edit">
    <span className="inline-edit-value">{children ?? value}</span>
    <button type="button" className="inline-edit-open" onClick={() => setEditing(true)} aria-label={`Editar ${label}`} title={`Editar ${label}`}><Pencil size={14} strokeWidth={1.75} aria-hidden="true" /></button>
  </span>;
  return <form action={action} className="inline-edit-form" onSubmit={() => { try { sessionStorage.setItem(FLAG, "1"); } catch { /* sin almacenamiento */ } }} onKeyDown={event => { if (event.key === "Escape") setEditing(false); }}>
    <input type="hidden" name="operation" value={operation} />
    {Object.entries(hidden).filter(([key]) => key !== name).map(([key, val]) => <input key={key} type="hidden" name={key} value={val} />)}
    {multiline ? <textarea className="input" name={name} defaultValue={value} maxLength={maxLength} rows={4} aria-label={label} autoFocus />
      : <input className="input" name={name} defaultValue={value} maxLength={maxLength} type={type} inputMode={type === "number" ? "decimal" : undefined} step={type === "number" ? "0.01" : undefined} min={type === "number" ? "0" : undefined} aria-label={label} required autoFocus />}
    <button type="submit" className="inline-edit-ok" disabled={pending} aria-label={`Guardar ${label}`} title="Guardar"><Check size={16} strokeWidth={1.75} aria-hidden="true" /></button>
    <button type="button" className="inline-edit-cancel" onClick={() => setEditing(false)} aria-label="Cancelar" title="Cancelar"><X size={16} strokeWidth={1.75} aria-hidden="true" /></button>
    {state.error && <p role="alert" className="form-error">{state.error}</p>}
  </form>;
}
