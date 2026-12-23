import { formatDate, plural } from "@/lib/format";
import { requireLegacyModules } from "@/lib/features";
import { randomUUID } from "node:crypto";
import { requireSession } from "@/lib/auth/session";
import { RoutineBuilder } from "@/components/routine-builder";
import { getRoutinesBoard } from "@/services/customers";

export default async function RoutinesPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  requireLegacyModules();
  const context = await requireSession();
  const params = await searchParams;
  const query = (params.q ?? "").trim().slice(0, 100);
  const { customers, routines } = await getRoutinesBoard(context, query);
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Rutinas</h1>
          <p>Asigna planes de entrenamiento y conserva el historial de ejercicios.</p>
        </div>
      </div>
      <form className="record-search">
        <input
          className="input"
          name="q"
          defaultValue={query}
          placeholder="Código, nombre o apellido"
          aria-label="Buscar socio"
          maxLength={100}
        />
        <button className="button button-primary button-default" type="submit">
          Buscar
        </button>
      </form>
      <section className="card record-card">
        <h2>Asignar rutina</h2>
        {customers.length ? (
          <RoutineBuilder
            customers={customers.map((customer) => ({
              ...customer,
              name: `${customer.firstName} ${customer.lastName}`,
            }))}
            requestKey={randomUUID()}
          />
        ) : (
          <p>No hay socios activos disponibles.</p>
        )}
      </section>
      <section className="card record-card">
        <h2>Últimas rutinas</h2>
        {routines.map((routine) => (
          <details key={routine.id} className="portal-record">
            <summary>
              {routine.customer.code} · {routine.customer.firstName} {routine.customer.lastName} · {routine.name}
              {!routine.isActive ? " · Inactiva" : ""}
            </summary>
            <p>
              {routine.notes || "Sin notas"} · {plural(routine.exercises.length, "ejercicio")}
            </p>
            <ul>
              {routine.exercises.map((exercise) => (
                <li key={exercise.id}>
                  Día {exercise.dayOfWeek}: {exercise.name} · {exercise.sets} × {exercise.reps} · descanso{" "}
                  {exercise.restSeconds}s
                </li>
              ))}
            </ul>
            <p>Asignada {formatDate(routine.createdAt)}</p>
          </details>
        ))}
        {!routines.length && <p>Aún no se han asignado rutinas.</p>}
      </section>
    </>
  );
}
