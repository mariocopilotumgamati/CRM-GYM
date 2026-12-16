"use client";

import { useState } from "react";
import { useActionState } from "react";
import { assignRoutineAction } from "@/app/(workspace)/member-portal-actions";
import { Button } from "@/components/ui/button";

type Exercise = {
  dayOfWeek: string;
  name: string;
  sets: string;
  reps: string;
  restSeconds: string;
  instructions: string;
};
const blankExercise = (): Exercise => ({
  dayOfWeek: "1",
  name: "",
  sets: "3",
  reps: "10",
  restSeconds: "60",
  instructions: "",
});
const days = ["", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];

export function RoutineBuilder({
  customers,
  requestKey,
}: {
  customers: { id: string; code: string; name: string }[];
  requestKey: string;
}) {
  const [state, action, pending] = useActionState(assignRoutineAction, {});
  const [exercises, setExercises] = useState<Exercise[]>([blankExercise()]);
  function update(index: number, patch: Partial<Exercise>) {
    setExercises((current) => current.map((item, position) => (position === index ? { ...item, ...patch } : item)));
  }
  return (
    <form action={action} className="record-form">
      <input type="hidden" name="requestKey" value={requestKey} />
      <fieldset className="portal-form-fields" disabled={pending || Boolean(state.success)}>
        <label className="form-field">
          <span>Socio</span>
          <select className="input" name="customerId" required defaultValue="">
            <option value="" disabled>
              Selecciona un socio
            </option>
            {customers.map((customer) => (
              <option key={customer.id} value={customer.id}>
                {customer.code} · {customer.name}
              </option>
            ))}
          </select>
        </label>
        <label className="form-field">
          <span>Nombre de rutina</span>
          <input className="input" name="name" required maxLength={100} />
        </label>
        <label className="form-field">
          <span>Notas</span>
          <textarea className="input" name="notes" maxLength={1000} rows={2} />
        </label>
        <input type="hidden" name="exercises" value={JSON.stringify(exercises)} />
        <div className="portal-exercise-list">
          {exercises.map((exercise, index) => (
            <fieldset className="card" key={index}>
              <legend>Ejercicio {index + 1}</legend>
              <div className="record-fields">
                <label className="form-field">
                  <span>Día</span>
                  <select
                    className="input"
                    value={exercise.dayOfWeek}
                    onChange={(event) => update(index, { dayOfWeek: event.target.value })}
                  >
                    {days.slice(1).map((day, offset) => (
                      <option key={day} value={String(offset + 1)}>
                        {day}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="form-field">
                  <span>Ejercicio</span>
                  <input
                    className="input"
                    value={exercise.name}
                    required
                    maxLength={100}
                    onChange={(event) => update(index, { name: event.target.value })}
                  />
                </label>
                <label className="form-field">
                  <span>Series</span>
                  <input
                    className="input"
                    type="number"
                    min="1"
                    max="50"
                    value={exercise.sets}
                    required
                    onChange={(event) => update(index, { sets: event.target.value })}
                  />
                </label>
                <label className="form-field">
                  <span>Repeticiones</span>
                  <input
                    className="input"
                    value={exercise.reps}
                    required
                    maxLength={40}
                    onChange={(event) => update(index, { reps: event.target.value })}
                  />
                </label>
                <label className="form-field">
                  <span>Descanso (segundos)</span>
                  <input
                    className="input"
                    type="number"
                    min="0"
                    max="3600"
                    value={exercise.restSeconds}
                    required
                    onChange={(event) => update(index, { restSeconds: event.target.value })}
                  />
                </label>
                <label className="form-field">
                  <span>Indicaciones</span>
                  <input
                    className="input"
                    value={exercise.instructions}
                    maxLength={500}
                    onChange={(event) => update(index, { instructions: event.target.value })}
                  />
                </label>
              </div>
              {exercises.length > 1 && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setExercises((current) => current.filter((_, position) => position !== index))}
                >
                  Quitar ejercicio
                </Button>
              )}
            </fieldset>
          ))}
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={() => setExercises((current) => (current.length < 80 ? [...current, blankExercise()] : current))}
          disabled={exercises.length >= 80}
        >
          Agregar ejercicio
        </Button>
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
      <Button disabled={pending || !customers.length || Boolean(state.success)}>
        {pending ? "Guardando…" : "Asignar rutina"}
      </Button>
    </form>
  );
}
