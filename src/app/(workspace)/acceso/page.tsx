import { formatDateTime } from "@/lib/format";
import { requireSession } from "@/lib/auth/session";
import { DoorOpen, ShieldAlert, UserCheck } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { AccessConsole } from "@/components/access-console";
import { Pill } from "@/components/status-pill";
import { DataTable } from "@/components/data-table";
import { getAccessOverview } from "@/services/access";
export default async function AccessPage() {
  const ctx = await requireSession();
  const { todayCount, visits } = await getAccessOverview(ctx);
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
                <td data-label="Fecha y hora">{formatDateTime(v.createdAt)}</td>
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
