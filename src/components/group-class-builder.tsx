"use client";

import { useActionState } from "react";
import { createGroupClassAction } from "@/app/(workspace)/member-portal-actions";
import { Button } from "@/components/ui/button";

export function GroupClassBuilder({ requestKey }: { requestKey: string }) {
  const [state, action, pending] = useActionState(createGroupClassAction, {});
  return (
    <form action={action} className="record-form">
      <input type="hidden" name="requestKey" value={requestKey} />
      <fieldset className="portal-form-fields" disabled={pending || Boolean(state.success)}>
        <div className="record-fields">
          <label className="form-field">
            <span>Clase</span>
            <input className="input" name="name" required maxLength={100} placeholder="Funcional, spinning, yoga…" />
          </label>
          <label className="form-field">
            <span>Entrenador</span>
            <input className="input" name="coachName" required maxLength={120} />
          </label>
          <label className="form-field">
            <span>Inicio (hora de Guatemala)</span>
            <input className="input" type="datetime-local" name="startsAt" required />
          </label>
          <label className="form-field">
            <span>Fin (hora de Guatemala)</span>
            <input className="input" type="datetime-local" name="endsAt" required />
          </label>
          <label className="form-field">
            <span>Cupos</span>
            <input className="input" type="number" name="capacity" min="1" max="10000" required defaultValue="10" />
          </label>
          <label className="form-field">
            <span>Descripción</span>
            <textarea className="input" name="description" rows={2} maxLength={500} />
          </label>
        </div>
      </fieldset>
      {state.error && (
        <p role="alert" className="form-error">
          {state.error}
        </p>
      )}
      {state.success && (
        <p role="status" className="form-help">
          {state.success}
        </p>
      )}
      <Button disabled={pending || Boolean(state.success)}>{pending ? "Programando…" : "Programar clase"}</Button>
    </form>
  );
}
