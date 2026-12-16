import { randomUUID } from "node:crypto";
import { requireMemberPortalSession } from "@/lib/member-portal-session";
import { getMemberRoutines } from "@/services/member-portal";
import { todayGuatemala } from "@/lib/membership-rules";
import { MemberProgressForm } from "@/components/member-progress-form";

const dayLabels = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

export default async function MemberRoutinePage() {
  const session = await requireMemberPortalSession();
  const routines = await getMemberRoutines(session);
  const todayNumber = new Date(`${todayGuatemala()}T00:00:00.000Z`).getUTCDay() || 7;
  if (!routines.length)
    return (
      <section className="card record-card">
        <h1>Mi rutina</h1>
        <p>El equipo del gimnasio todavía no ha asignado una rutina.</p>
      </section>
    );
  return (
    <section className="card record-card">
      <h1>Mi rutina</h1>
      <p>Entrenamiento de hoy: {dayLabels[todayNumber % 7]} · Los avances quedan asociados a tu cuenta.</p>
      {routines.map((routine) => (
        <article className="portal-record" key={routine.id}>
          <h2>{routine.name}</h2>
          {routine.notes && <p>{routine.notes}</p>}
          {routine.exercises
            .filter((exercise) => exercise.dayOfWeek === todayNumber)
            .map((exercise) => (
              <div className="portal-exercise" key={exercise.id}>
                <h3>{exercise.name}</h3>
                <p>
                  {exercise.sets} series × {exercise.reps} repeticiones · descanso {exercise.restSeconds}s
                </p>
                {exercise.instructions && <p>{exercise.instructions}</p>}
                {exercise.progress[0] && (
                  <p>
                    Último registro: {exercise.progress[0].setsCompleted} series · {exercise.progress[0].repsCompleted}{" "}
                    repeticiones
                    {exercise.progress[0].weightKg ? ` · ${exercise.progress[0].weightKg.toFixed(2)} kg` : ""} ·{" "}
                    {exercise.progress[0].performedAt.toLocaleDateString("es-GT", { timeZone: "America/Guatemala" })}
                  </p>
                )}
                <MemberProgressForm
                  routineId={routine.id}
                  exerciseId={exercise.id}
                  requestKey={randomUUID()}
                  sets={exercise.sets}
                  reps={exercise.reps}
                />
              </div>
            ))}
          {!routine.exercises.some((exercise) => exercise.dayOfWeek === todayNumber) && (
            <p>Esta rutina no tiene ejercicios asignados para hoy.</p>
          )}
          <details>
            <summary>Ver semana completa</summary>
            <ul>
              {routine.exercises.map((exercise) => (
                <li key={exercise.id}>
                  {dayLabels[exercise.dayOfWeek % 7]} · {exercise.name} · {exercise.sets} × {exercise.reps}
                  {exercise.instructions ? ` · ${exercise.instructions}` : ""}
                </li>
              ))}
            </ul>
          </details>
        </article>
      ))}
    </section>
  );
}
