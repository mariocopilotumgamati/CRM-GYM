import { formatDateTime, plural } from "@/lib/format";
import { requireLegacyModules } from "@/lib/features";
import { randomUUID } from "node:crypto";
import Link from "next/link";
import { requireSession } from "@/lib/auth/session";
import { GroupClassBuilder } from "@/components/group-class-builder";
import { listWorkspaceClasses } from "@/services/member-portal";

export default async function GroupClassesPage() {
  requireLegacyModules();
  const context = await requireSession();
  const classes = await listWorkspaceClasses(context);
  const now = new Date();
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Clases grupales</h1>
          <p>Programa horarios y controla reservas y asistencia.</p>
        </div>
      </div>
      <section className="card record-card">
        <h2>Programar clase</h2>
        <GroupClassBuilder requestKey={randomUUID()} />
      </section>
      <section className="card record-card">
        <h2>Próximas clases</h2>
        {classes.map((groupClass) => (
          <article className="portal-record" key={groupClass.id}>
            <h3>{groupClass.name}</h3>
            <p>
              {groupClass.coachName} · {formatDateTime(groupClass.startsAt)} · {plural(groupClass.capacity, "cupo")}
            </p>
            <p>
              {groupClass.description || "Sin descripción"} · {plural(groupClass._count.reservations, "reserva")}
            </p>
            <Link className="record-link" href={`/clases/${groupClass.id}`}>
              Ver lista y asistencia
            </Link>
            {!groupClass.isActive && <p>Clase desactivada.</p>}
            {groupClass.endsAt < now && <p>Horario finalizado.</p>}
          </article>
        ))}
        {!classes.length && <p>No hay clases programadas.</p>}
      </section>
    </>
  );
}
