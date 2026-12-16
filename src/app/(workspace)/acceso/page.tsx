import { requireSession } from "@/lib/auth/session";
import { DoorOpen, Search, ShieldAlert, UserCheck } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { getDb } from "@/lib/db";
import { AccessConsole } from "@/components/access-console";
import { Button } from "@/components/ui/button";
import { Pill } from "@/components/status-pill";
import { DataTable } from "@/components/data-table";
export default async function AccessPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const ctx = await requireSession();
  const q = ((await searchParams).q ?? "").trim().slice(0, 100);
  const db = getDb();
  const [candidates, visits] = await Promise.all([
    q
      ? db.customer.findMany({
          where: {
            gymId: ctx.gym.id,
            isActive: true,
            OR: ["firstName", "lastName", "phone", "code"].map((key) => ({
              [key]: { contains: q, mode: "insensitive" as const },
            })),
          },
          select: { code: true, firstName: true, lastName: true },
          orderBy: { lastName: "asc" },
          take: 10,
        })
      : [],
    db.attendance.findMany({
      where: { gymId: ctx.gym.id, ...(ctx.user.role === "STAFF" ? { actorId: ctx.user.id } : {}) },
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
      </div>
      <form className="record-search" role="search">
        <input
          className="input"
          name="q"
          defaultValue={q}
          maxLength={100}
          placeholder="Nombre, teléfono o código"
          aria-label="Buscar cliente para ingreso"
        />
        <Button>
          <Search size={15} aria-hidden="true" /> Buscar cliente
        </Button>
      </form>
      {q && !candidates.length && <p className="record-help">Sin clientes activos que coincidan.</p>}
      <AccessConsole
        admin={ctx.user.role === "ADMIN"}
        candidates={candidates.map((c) => ({ code: c.code, name: `${c.firstName} ${c.lastName}` }))}
      />
      <section className="card record-card">
        <h2>{ctx.user.role === "ADMIN" ? "Últimas 20 visitas" : "Mis últimas 20 visitas registradas"}</h2>
        <DataTable label="Visitas registradas" hidden={!visits.length}>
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
                <td>{v.createdAt.toLocaleString("es-GT", { timeZone: "America/Guatemala" })}</td>
                <td>{v.actor.name}</td>
                <td>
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
