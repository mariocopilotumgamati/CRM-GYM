import { getFinancialSummary } from "@/services/financial-summary";
import type { AuthContext } from "@/lib/auth/types";
import { AppError } from "@/lib/errors";

export async function FinancialSummary({ ctx, from, to, action }: { ctx: AuthContext; from: string; to: string; action?: string }) {
  if (ctx.user.role !== "ADMIN") return null;
  let data: Awaited<ReturnType<typeof getFinancialSummary>>;
  try { data = await getFinancialSummary(ctx, from, to); }
  catch (error) {
    if (error instanceof AppError) return <p role="alert">{error.message} <a href={action ?? "/reportes"}>Restablecer fechas</a></p>;
    throw error;
  }
  return <section className="card report-card" aria-label="Ingresos, gastos y utilidad">
    <h2>Ingresos, gastos y utilidad</h2>
    {action && <form method="get" action={action} className="record-fields"><label>Desde<input className="input" type="date" name="from" defaultValue={from} required /></label><label>Hasta<input className="input" type="date" name="to" defaultValue={to} required /></label><button className="button button-primary">Aplicar fechas</button></form>}
    <p>{from} – {to} · Todo el gimnasio; solo se aplica el rango de fechas.</p>
    <div className="report-summary-grid"><p>Membresías: <strong>Q {data.memberships}</strong></p><p>Ventas: <strong>Q {data.sales}</strong></p><p>Reintegros: <strong>Q {data.refunds}</strong></p><p>Ingresos netos: <strong>Q {data.income}</strong></p><p>Gastos vigentes: <strong>Q {data.expenses}</strong></p><p>Utilidad: <strong>Q {data.profit}</strong></p></div>
    <p>Utilidad por cobros: ingresos confirmados menos reintegros y gastos pagados vigentes. No incluye movimientos de caja ni costo de inventario no registrado como gasto. Las anulaciones excluyen el gasto de su período original.</p>
    {data.categories.map(c => <p key={c.category}>{c.category}: Q {c.amount}</p>)}
    <a className="button button-outline" href={`/api/reports?${new URLSearchParams({ view: "financial", from, to })}`}>Descargar ingresos, gastos y utilidad CSV</a>
  </section>;
}
