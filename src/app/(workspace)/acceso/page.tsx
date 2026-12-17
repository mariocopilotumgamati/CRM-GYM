import { requireSession } from "@/lib/auth/session";
import { DoorOpen, ShieldAlert, UserCheck } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { getDb } from "@/lib/db";
import { todayGuatemala } from "@/lib/membership-rules";
import { AccessConsole } from "@/components/access-console";
import { Pill } from "@/components/status-pill";
import { DataTable } from "@/components/data-table";
export default async function AccessPage() {
  const ctx = await requireSession();
  const db = getDb();
  const own = ctx.user.role === "STAFF" ? { actorId: ctx.user.id } : {};
  const dayStart = new Date(`${todayGuatemala()}T00:00:00-06:00`);
  const [todayCount, visits] = await Promise.all([
    db.attendance.count({ where: { gymId: ctx.gym.id, createdAt: { gte: dayStart }, ...own } }),
    db.attendance.findMany({
      where: { gymId: ctx.gym.id, ...own },
      include: { customer: { select: { firstName: true, lastName: true } }, actor: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
  ]);
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Control de acceso</h1>
          <p>Validación de membresías y registro de asistencia</p>
        </div>
        <p className="access-today" aria-label="Ingresos de hoy">
          <b>{todayCount}</b>
          <span>{todayCount === 1 ? "ingreso hoy" : "ingresos hoy"}</span>
        </p>
      </div>
      <AccessConsole admin={ctx.user.role === "ADMIN"} />
      <section className="card record-card">
        <h2>{ctx.user.role === "ADMIN" ? "Últimas 20 visitas" : "Mis últimas 20 visitas registradas"}</h2>
        <DataTable label="Visitas registradas" hidden={!visits.length} stack>
          <thead>
            <tr>
              <th>Cliente</th>
              <th>Fecha y hora</th>
              <th>Registró</th>
              <th>Tipo</th>
            </tr>
          </thead>
          <tbody>
            {visits.map((v) => (
              <tr key={v.id}>
                <td>
                  <strong>
                    {v.customer.firstName} {v.customer.lastName}
                  </strong>
                </td>
                <td data-label="Fecha y hora">
                  {v.createdAt.toLocaleString("es-GT", { timeZone: "America/Guatemala" })}
                </td>
                <td data-label="Registró">{v.actor.name}</td>
                <td data-label="Tipo">
                  {v.isException ? (
                    <Pill tone="warn" dot={false}>
                      <ShieldAlert size={12} aria-hidden="true" /> Excepción auditada
                    </Pill>
                  ) : (
                    <Pill tone="ok" dot={false}>
                      <UserCheck size={12} aria-hidden="true" /> Membresía vigente
                    </Pill>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable>
        {!visits.length && (
          <EmptyState icon={DoorOpen} title="No hay visitas registradas" hint="Cada ingreso validado aparecerá aquí." />
        )}
      </section>
    </>
  );
}
