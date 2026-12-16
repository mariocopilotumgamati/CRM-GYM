"use client";

import { useActionState } from "react";
import { recordProgressAction } from "@/app/socio/actions";
import { Button } from "@/components/ui/button";

export function MemberProgressForm({
  routineId,
  exerciseId,
  requestKey,
  sets,
  reps,
}: {
  routineId: string;
  exerciseId: string;
  requestKey: string;
  sets: number;
  reps: string;
}) {
  const [state, action, pending] = useActionState(recordProgressAction, {});
  const suggestedReps = Number(reps.match(/\d+/)?.[0] ?? 1);
  return (
    <form action={action} className="record-form">
      <input type="hidden" name="routineId" value={routineId} />
      <input type="hidden" name="exerciseId" value={exerciseId} />
      <input type="hidden" name="requestKey" value={requestKey} />
      <div className="record-fields">
        <label className="form-field">
          <span>Series completadas</span>
          <input className="input" type="number" name="setsCompleted" min="1" max="50" defaultValue={sets} required />
        </label>
        <label className="form-field">
          <span>Repeticiones</span>
          <input
            className="input"
            type="number"
            name="repsCompleted"
            min="1"
            max="1000"
            defaultValue={suggestedReps}
            required
          />
        </label>
        <label className="form-field">
          <span>Peso en kg (opcional)</span>
          <input className="input" type="number" name="weightKg" min="0" max="99999" step="0.01" />
        </label>
        <label className="form-field">
          <span>Nota</span>
          <input className="input" name="note" maxLength={500} />
        </label>
      </div>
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
      <Button size="sm" variant="outline" disabled={pending}>
        {pending ? "Guardando…" : "Registrar avance"}
      </Button>
    </form>
  );
}
