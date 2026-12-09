import { requireLegacyModules } from "@/lib/features";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { getClassRoster } from "@/services/member-portal";
import { ClassAttendanceForm } from "@/components/class-attendance-form";

export default async function GroupClassRosterPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  requireLegacyModules();
    const context = await requireSession();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const page = Number(query.page ?? "1");
  if (!Number.isInteger(page) || page < 1 || page > 10000) notFound();
  const roster = await getClassRoster(context, id, page);
  if (!roster) notFound();
  if (page > roster.pages) notFound();
  const now = new Date();
  return <>
    <div className="page-heading"><div><h1>{roster.groupClass.name}</h1><p>{roster.groupClass.startsAt.toLocaleString("es-GT", { timeZone: "America/Guatemala" })} · {roster.total}/{roster.groupClass.capacity} reservas</p></div><Link className="record-link" href="/clases">Volver a clases</Link></div>
    <section className="card table-scroll">
      <table className="data-table"><thead><tr><th>Socio</th><th>Estado</th><th>Acción</th></tr></thead><tbody>
        {roster.reservations.map(reservation => <tr key={reservation.id}>
          <td>{reservation.customer.code} · {reservation.customer.firstName} {reservation.customer.lastName}</td>
          <td>{reservation.status === "BOOKED" ? "Reservado" : reservation.status === "ATTENDED" ? "Asistió" : reservation.status === "NO_SHOW" ? "Ausente" : "Cancelado"}</td>
          <td>{reservation.status === "BOOKED" && now >= roster.groupClass.startsAt && now < roster.groupClass.endsAt
            ? <ClassAttendanceForm reservationId={reservation.id} attendance="ATTENDED" />
            : reservation.status === "BOOKED" && now >= roster.groupClass.endsAt
              ? <ClassAttendanceForm reservationId={reservation.id} attendance="NO_SHOW" />
              : "—"}</td>
        </tr>)}
      </tbody></table>
      {!roster.total && <p className="record-empty">Aún no hay reservas para esta clase.</p>}
    </section>
    <nav className="record-pagination" aria-label="Paginación de reservas">
      <span>Página {roster.page} de {roster.pages}</span>
      {roster.page > 1 && <Link className="record-link" href={`/clases/${id}?page=${roster.page - 1}`}>Anterior</Link>}
      {roster.page < roster.pages && <Link className="record-link" href={`/clases/${id}?page=${roster.page + 1}`}>Siguiente</Link>}
    </nav>
  </>;
}
