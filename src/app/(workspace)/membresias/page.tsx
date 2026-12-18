import Link from "next/link";
import { formatCivilDate } from "@/lib/format";
import { IdCard } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { StatusPill } from "@/components/status-pill";
import { requireSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { RecordForm } from "@/components/record-form";
import { effectiveStatus, membershipLabels } from "@/lib/membership-rules";
import { Button } from "@/components/ui/button";
import { DataTable } from "@/components/data-table";
export default async function Memberships() {
  const ctx = await requireSession();
  const rows = await getDb().membership.findMany({
    where: { gymId: ctx.gym.id },
    include: { customer: true, promotion: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Membresías</h1>
          <p>Últimas 100 solicitudes e historial contratado</p>
        </div>
        {ctx.user.role === "ADMIN" && (
          <Button asChild>
            <Link href="/planes">Administrar planes</Link>
          </Button>
        )}
      </div>
      <p className="record-help">
        Crea una solicitud desde el perfil del cliente. Permanecerá pendiente hasta confirmar su pago en el módulo
        Pagos.
      </p>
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
              <td data-label="Precio (GTQ)">Q {m.appliedPrice.toFixed(2)}</td>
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
        <EmptyState icon={IdCard} title="No hay membresías" hint="Registra un cliente y solicita su primer plan." />
      )}
    </>
  );
}
