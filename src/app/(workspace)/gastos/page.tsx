import { randomUUID } from "node:crypto";
import { ExportButton } from "@/components/export-button";
import { Ban, Banknote, Calendar, Landmark, Receipt, Tag, User } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { requireRole } from "@/lib/auth/session";
import { todayGuatemala } from "@/lib/membership-rules";
import { publicError } from "@/lib/errors";
import { getExpenses } from "@/services/expenses";
import { RecordForm } from "@/components/record-form";

export default async function Expenses({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requireRole(["ADMIN"]);
  const params = await searchParams;
  const today = todayGuatemala(), from = params.from ?? `${today.slice(0, 7)}-01`, to = params.to ?? today;
  let data: Awaited<ReturnType<typeof getExpenses>>;
  try { data = await getExpenses(ctx, from, to, params); }
  catch (error) { return <><p role="alert">{publicError(error).error}</p><a href="/gastos">Restablecer filtros</a></>; }
  const link = (page: number) => `/gastos?${new URLSearchParams({ from, to, ...data.filters, page: String(page) })}`;
  return <>
    <div className="page-heading"><div><h1>Gastos</h1><p>Pagos realizados · Administración</p></div><ExportButton kind="expenses" query={`?from=${from}&to=${to}`} /></div>
    <p>Este registro clasifica gastos; no retira ni reintegra efectivo. Si el pago salió de caja, registra su salida en Caja una sola vez. La utilidad resta únicamente gastos vigentes, nunca CashMovement.</p>
    <section className="card"><h2>Registrar gasto pagado</h2><RecordForm operation="expense" hidden={{ requestKey: randomUUID() }} fields={[
      { name: "category", label: "Categoría", required: true, maxLength: 80 },
      { name: "description", label: "Descripción", required: true, maxLength: 500 },
      { name: "amount", label: "Importe GTQ (hasta dos decimales)", required: true, maxLength: 11 },
      { name: "paidAt", label: "Fecha de pago (Guatemala)", type: "date", value: today, max: today, required: true },
      { name: "method", label: "Método", options: [{ value: "CASH", label: "Efectivo" }, { value: "TRANSFER", label: "Transferencia" }] },
    ]} submit="Registrar gasto" /></section>
    <form className="record-form" method="get"><div className="record-fields">
      <label>Desde<input className="input" name="from" type="date" defaultValue={from} required /></label>
      <label>Hasta<input className="input" name="to" type="date" defaultValue={to} required /></label>
      <label>Categoría exacta<input className="input" name="category" maxLength={80} defaultValue={data.filters.category} /></label>
      <label>Método<select className="input" name="method" defaultValue={data.filters.method}><option value="">Todos</option><option value="CASH">Efectivo</option><option value="TRANSFER">Transferencia</option></select></label>
      <label>Estado<select className="input" name="status" defaultValue={data.filters.status}><option value="active">Vigentes</option><option value="voided">Anulados</option><option value="all">Todos</option></select></label>
    </div><button className="button button-primary">Filtrar</button></form>
    <section className="card"><h2>Total vigente: Q {data.total}</h2><div className="chips">{data.totals.map(t => <span key={t.category} className="pill pill-neutral"><Tag size={12} strokeWidth={1.75} aria-hidden="true" />{t.category}: Q {t.amount}</span>)}</div></section>
    <div className="table-scroll"><table className="data-table"><thead><tr><th>Pago / responsable</th><th>Categoría / descripción</th><th>Importe / método</th><th>Estado</th></tr></thead><tbody>
      {data.rows.map(row => <tr key={row.id}><td><span className="meta-line"><Calendar size={14} strokeWidth={1.75} aria-hidden="true" />{row.paidAt.toLocaleDateString("es-GT", { timeZone: "America/Guatemala" })}</span><span className="meta-line"><User size={14} strokeWidth={1.75} aria-hidden="true" />{row.createdBy.name}</span></td><td><span className="pill pill-info">{row.category}</span><br />{row.description}</td><td><strong className="money">Q {row.amount.toFixed(2)}</strong><span className="meta-line">{row.method === "CASH" ? <Banknote size={14} strokeWidth={1.75} aria-hidden="true" /> : <Landmark size={14} strokeWidth={1.75} aria-hidden="true" />}{row.method === "CASH" ? "Efectivo" : "Transferencia"}</span></td><td>{row.voidedAt ? <span className="pill pill-bad">Anulado: {row.voidReason}</span> : <details><summary><Ban size={14} strokeWidth={1.75} aria-hidden="true" /> Anular gasto</summary><p>Corrige un registro; no confirma un reintegro ni modifica caja.</p><RecordForm operation="expense-void" hidden={{ id: row.id, requestKey: randomUUID() }} fields={[{ name: "reason", label: "Motivo (mínimo 10 caracteres)", required: true, maxLength: 500 }]} submit="Confirmar anulación" /></details>}</td></tr>)}
    </tbody></table></div>
    {!data.rows.length && <EmptyState icon={Receipt} title="Sin gastos en este período" hint="Cambia las fechas o los filtros, o registra un gasto pagado en el formulario de arriba." />}
    <p>{data.count} resultados · Página {data.filters.page}</p><nav aria-label="Páginas de gastos">{data.filters.page > 1 && <a href={link(data.filters.page - 1)}>Anterior</a>} {data.filters.page * 25 < data.count && <a href={link(data.filters.page + 1)}>Siguiente</a>}</nav>
  </>;
}
