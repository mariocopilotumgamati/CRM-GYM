import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireMemberPortalSession } from "@/lib/member-portal-session";
import { listMemberClasses } from "@/services/member-portal";
import { MemberClassActions } from "@/components/member-class-actions";

export default async function MemberClassesPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const session = await requireMemberPortalSession();
  const params = await searchParams;
  const page = Number(params.page ?? "1");
  if (!Number.isInteger(page) || page < 1 || page > 10000) notFound();
  const data = await listMemberClasses(session, page);
  if (page > data.pages) notFound();
  return (
    <section className="card record-card">
      <h1>Clases y reservas</h1>
      <p>Las reservas requieren membresía vigente. Puedes cancelar antes del inicio para liberar el cupo.</p>
      {data.classes.map((groupClass) => (
        <article className="portal-record" key={groupClass.id}>
          <h2>{groupClass.name}</h2>
          <p>
            {groupClass.startsAt.toLocaleString("es-GT", { timeZone: "America/Guatemala" })} –{" "}
            {groupClass.endsAt.toLocaleString("es-GT", { timeZone: "America/Guatemala" })}
          </p>
          <p>
            Entrenador: {groupClass.coachName} · Cupos: {groupClass.occupied}/{groupClass.capacity}
          </p>
          {groupClass.description && <p>{groupClass.description}</p>}
          {groupClass.reservation ? (
            <>
              <p>
                {groupClass.reservation.status === "ATTENDED"
                  ? "Asistencia registrada."
                  : groupClass.reservation.status === "NO_SHOW"
                    ? "Ausencia registrada."
                    : "Tienes una reserva."}
              </p>
              {groupClass.reservation.status === "BOOKED" && (
                <MemberClassActions
                  classId={groupClass.id}
                  reservationId={groupClass.reservation.id}
                  requestKey={randomUUID()}
                />
              )}
            </>
          ) : groupClass.occupied < groupClass.capacity ? (
            <MemberClassActions classId={groupClass.id} requestKey={randomUUID()} />
          ) : (
            <p>Sin cupos disponibles.</p>
          )}
        </article>
      ))}
      {!data.total && <p>No hay clases próximas disponibles.</p>}
      {data.pages > 1 && (
        <nav className="record-pagination" aria-label="Paginación de clases">
          <span>
            Página {data.page} de {data.pages}
          </span>
          {data.page > 1 && (
            <Link className="record-link" href={`/socio/clases?page=${data.page - 1}`}>
              Anterior
            </Link>
          )}
          {data.page < data.pages && (
            <Link className="record-link" href={`/socio/clases?page=${data.page + 1}`}>
              Siguiente
            </Link>
          )}
        </nav>
      )}
    </section>
  );
}
