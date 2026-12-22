import Link from "next/link";
import { ExportButton } from "@/components/export-button";
import { CreditCard, Eye, Search, Wallet } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { StatusPill } from "@/components/status-pill";
import { requireSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { DataTable } from "@/components/data-table";
import { AutoFilterForm } from "@/components/auto-filter-form";
import { formatMoney } from "@/lib/format";
const statuses = [
  ["", "Todos"],
  ["PENDING", "Pendientes"],
  ["CONFIRMED", "Confirmados"],
  ["REJECTED", "Rechazados"],
] as const;
const methods = [
  ["", "Todos los métodos"],
  ["CASH", "Efectivo"],
  ["TRANSFER", "Transferencia"],
] as const;
export default async function Payments({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; method?: string }>;
}) {
  const ctx = await requireSession();
  const db = getDb();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim().slice(0, 100);
  const status = statuses.find((s) => s[0] === sp.status)?.[0] ?? "";
  const method = methods.find((m) => m[0] === sp.method)?.[0] ?? "";
  const href = (o: Record<string, string>) =>
    `/pagos?${new URLSearchParams(Object.entries({ q, status, method, ...o }).filter(([, v]) => v))}`;
  // Las tres lecturas son independientes: se lanzan juntas.
  const rowsQuery = db.payment.findMany({
    where: {
      gymId: ctx.gym.id,
      ...(ctx.user.role === "STAFF" ? { recordedById: ctx.user.id } : {}),
      ...(status ? { status } : {}),
      ...(method ? { method } : {}),
      ...(q
        ? {
            membership: {
              customer: {
                OR: [
                  { firstName: { contains: q, mode: "insensitive" } },
                  { lastName: { contains: q, mode: "insensitive" } },
                  { code: { contains: q, mode: "insensitive" } },
                ],
              },
            },
          }
        : {}),
    },
    include: {
      _count: { select: { compensations: true } },
      membership: { include: { customer: { select: { firstName: true, lastName: true } } } },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  const pendingQuery =
    ctx.user.role === "ADMIN"
      ? db.payment.count({ where: { gymId: ctx.gym.id, status: "PENDING" } })
      : Promise.resolve(null);
  const dueQuery = db.membership.findMany({
    where: {
      gymId: ctx.gym.id,
      status: "PENDING",
      customer: { isActive: true },
      payments: { none: { status: { in: ["PENDING", "CONFIRMED"] } } },
    },
    include: { customer: { select: { firstName: true, lastName: true } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  const [rows, pending, due] = await Promise.all([rowsQuery, pendingQuery, dueQuery]);
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Pagos</h1>
          <p>
            {pending !== null
              ? `${pending} ${pending === 1 ? "transferencia pendiente" : "transferencias pendientes"} de aprobación`
              : "Cobros registrados por tu cuenta"}
          </p>
        </div>
        {ctx.user.role === "ADMIN" && (
          <ExportButton
            kind="payments"
            query={`?${new URLSearchParams(Object.entries({ q, status, method, from: "2000-01-01" }).filter(([, v]) => v))}`}
          />
        )}
      </div>
      <section className="card record-card">
        <h2>Solicitudes por cobrar</h2>
        {!due.length && (
          <EmptyState
            icon={CreditCard}
            title="No hay solicitudes por cobrar"
            hint="Crea una membresía desde el perfil del cliente y aparecerá aquí."
          />
        )}
        <DataTable label="Solicitudes por cobrar" hidden={!due.length} stack>
          <thead>
            <tr>
              <th>Cliente</th>
              <th className="hide-sm">Plan</th>
              <th>GTQ</th>
              <th>Acción</th>
            </tr>
          </thead>
          <tbody>
            {due.map((m) => (
              <tr key={m.id}>
                <td>
                  {m.customer.firstName} {m.customer.lastName}
                </td>
                <td className="hide-sm">{m.planName}</td>
                <td>{formatMoney(m.appliedPrice)}</td>
                <td>
                  <Link className="record-link" href={`/pagos/nuevo?membership=${m.id}`}>
                    <CreditCard size={14} strokeWidth={1.75} aria-hidden="true" /> Registrar cobro
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      </section>
      <section className="card record-card">
        <h2>Últimos 100 pagos</h2>
        <AutoFilterForm action="/pagos" className="directory-bar" role="search">
          <div className="directory-search">
            <Search size={16} aria-hidden="true" />
            <input
              className="input"
              name="q"
              defaultValue={q}
              maxLength={100}
              placeholder="Buscar por cliente o código"
              aria-label="Buscar pagos por cliente"
            />
          </div>
          <input type="hidden" name="status" value={status} />
          <input type="hidden" name="method" value={method} />
        </AutoFilterForm>
        <div className="filter-groups">
          <div className="chips" role="group" aria-label="Estado del pago">
            {statuses.map(([v, l]) => (
              <a key={v} className="chip" href={href({ status: v })} aria-current={status === v ? "true" : undefined}>
                {l}
              </a>
            ))}
          </div>
          <div className="chips" role="group" aria-label="Método del pago">
            {methods.map(([v, l]) => (
              <a key={v} className="chip" href={href({ method: v })} aria-current={method === v ? "true" : undefined}>
                {l}
              </a>
            ))}
          </div>
        </div>
        <DataTable label="Historial de pagos" stack hidden={!rows.length}>
          <thead>
            <tr>
              <th>Cliente</th>
              <th className="hide-sm">Método</th>
              <th>Importe</th>
              <th>Estado</th>
              <th>Detalle</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id}>
                <td>
                  {p.membership.customer.firstName} {p.membership.customer.lastName}
                </td>
                <td className="hide-sm">{p.method === "CASH" ? "Efectivo" : "Transferencia"}</td>
                <td>{formatMoney(p.amount)}</td>
                <td>
                  <StatusPill
                    status={p.status}
                    label={{ CONFIRMED: "Confirmado", PENDING: "Pendiente", REJECTED: "Rechazado" }[p.status]}
                  />
                  {p._count.compensations > 0 && ` (${p._count.compensations} compensaciones)`}
                </td>
                <td>
                  <Link className="record-link" href={`/pagos/${p.id}`}>
                    <Eye size={14} strokeWidth={1.75} aria-hidden="true" /> Ver pago
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable>
        {!rows.length && (
          <EmptyState
            kind={q || status || method ? "filtered" : "empty"}
            clearHref="/pagos"
            icon={Wallet}
            title={q || status || method ? "Ningún pago coincide" : "Sin pagos registrados"}
            hint={
              q || status || method
                ? "Cambia la búsqueda o quita los filtros."
                : "Los cobros de membresías aparecerán aquí al registrarlos."
            }
          />
        )}
      </section>
    </>
  );
}
