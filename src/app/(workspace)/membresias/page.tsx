import Link from "next/link";
import { formatCivilDate, formatMoney } from "@/lib/format";
import { IdCard } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { StatusPill } from "@/components/status-pill";
import { requireSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { RecordForm } from "@/components/record-form";
import { effectiveStatus, membershipLabels } from "@/lib/membership-rules";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/data-table";
export default async function Memberships({ searchParams }: { searchParams: Promise<{ estado?: string }> }) {
  const ctx = await requireSession();
  const { estado = "" } = await searchParams;
  const all = await getDb().membership.findMany({
    where: { gymId: ctx.gym.id },
    include: { customer: true, promotion: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  const withStatus = all.map((m) => ({ m, status: effectiveStatus(m.status, m.endDate) }));
  const tabs: [string, string][] = [
    ["", "Todas"],
    ["ACTIVE", "Activas"],
    ["PENDING", "Pendientes"],
    ["EXPIRED", "Vencidas"],
    ["FROZEN", "Congeladas"],
    ["CANCELLED", "Canceladas"],
  ];
  const count = (key: string) => (key ? withStatus.filter((x) => x.status === key).length : withStatus.length);
  const rows = (estado ? withStatus.filter((x) => x.status === estado) : withStatus).map((x) => x.m);
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Membresías</h1>
          <p>Historial contratado. Una solicitud queda pendiente hasta confirmar su pago en Pagos.</p>
        </div>
        {ctx.user.role === "ADMIN" && (
          <Button asChild>
            <Link href="/planes">Administrar planes</Link>
          </Button>
        )}
      </div>
      <div className="chips" role="group" aria-label="Estado de la membresía">
        {tabs.map(([key, label]) => (
          <Link
            key={key}
            className="chip"
            href={key ? `/membresias?estado=${key}` : "/membresias"}
            aria-current={estado === key ? "true" : undefined}
          >
            {label} <span className="chip-count">{count(key)}</span>
          </Link>
        ))}
      </div>
      <DataTable label="Membresías" card hidden={!rows.length} stack>
        <thead>
          <tr>
            <th>Cliente</th>
            <th>Plan</th>
            <th>Vigencia</th>
            <th>GTQ</th>
            <th>Estado</th>
            <th>Acciones</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((m) => (
            <tr key={m.id}>
              <td>
                <Link className="record-link" href={`/clientes/${m.customerId}`}>
                  {m.customer.firstName} {m.customer.lastName}
                </Link>
              </td>
              <td data-label="Plan">
                {m.planName}
                {m.promotion && <small className="record-help">Promoción: {m.promotion.name}</small>}
              </td>
              <td data-label="Vigencia">
                {formatCivilDate(m.startDate)} — {formatCivilDate(m.endDate)}
              </td>
              <td data-label="Precio (GTQ)">{formatMoney(m.appliedPrice)}</td>
              <td data-label="Estado">
                <StatusPill
                  status={effectiveStatus(m.status, m.endDate)}
                  label={membershipLabels[effectiveStatus(m.status, m.endDate)]}
                />
              </td>
              <td>
                {ctx.user.role === "ADMIN" && m.status === "PENDING" && (
                  <RecordForm
                    operation="cancel"
                    fields={[]}
                    hidden={{ id: m.id }}
                    submit="Cancelar solicitud"
                    confirm={{
                      title: "¿Cancelar la solicitud?",
                      body: "La solicitud pendiente se cancela y no activará la membresía.",
                      label: "Cancelar solicitud",
                    }}
                  />
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </DataTable>
      {!rows.length && (
        <EmptyState
          kind={estado ? "filtered" : "empty"}
          clearHref="/membresias"
          icon={IdCard}
          title={estado ? "Sin membresías en este estado" : "No hay membresías"}
          hint={estado ? "Prueba con otro estado." : "Registra un cliente y solicita su primer plan."}
        />
      )}
    </>
  );
}
