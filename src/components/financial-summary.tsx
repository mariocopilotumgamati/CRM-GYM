import { getFinancialSummary } from "@/services/financial-summary";
import type { AuthContext } from "@/lib/auth/types";
import { AppError } from "@/lib/errors";
import { Download, Receipt, TrendingDown, TrendingUp, Wallet } from "lucide-react";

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
    <p className="record-help">{from} – {to} · Todo el gimnasio; solo se aplica el rango de fechas.</p>
    <div className="fin-grid">
      <div className="fin-tile"><span className="kpi-mini-icon tone-info"><TrendingUp size={18} strokeWidth={1.75} aria-hidden="true" /></span><small>Ingresos netos</small><strong>Q {data.income}</strong><span className="fin-sub">Membresías Q {data.memberships} · Ventas Q {data.sales}</span></div>
      <div className="fin-tile"><span className="kpi-mini-icon tone-warn"><Wallet size={18} strokeWidth={1.75} aria-hidden="true" /></span><small>Reintegros</small><strong>Q {data.refunds}</strong><span className="fin-sub">Anulaciones y devoluciones</span></div>
      <div className="fin-tile"><span className="kpi-mini-icon tone-bad"><Receipt size={18} strokeWidth={1.75} aria-hidden="true" /></span><small>Gastos vigentes</small><strong>Q {data.expenses}</strong><span className="fin-sub">{data.categories.length} categorías</span></div>
      <div className={`fin-tile fin-profit ${Number(data.profit) < 0 ? "is-loss" : "is-gain"}`}><span className="kpi-mini-icon">{Number(data.profit) < 0 ? <TrendingDown size={18} strokeWidth={1.75} aria-hidden="true" /> : <TrendingUp size={18} strokeWidth={1.75} aria-hidden="true" />}</span><small>Utilidad</small><strong>Q {data.profit}</strong><span className="fin-sub">Ingresos − reintegros − gastos</span></div>
    </div>
    {!!data.categories.length && <div className="chips" aria-label="Gastos por categoría">{data.categories.map(c => <span key={c.category} className="pill pill-neutral">{c.category}: Q {c.amount}</span>)}</div>}
    <p className="record-help">Utilidad por cobros: ingresos confirmados menos reintegros y gastos pagados vigentes. No incluye movimientos de caja ni costo de inventario no registrado como gasto. Las anulaciones excluyen el gasto de su período original.</p>
    <a className="button button-outline button-default" href={`/api/reports?${new URLSearchParams({ view: "financial", from, to })}`}><Download size={16} strokeWidth={1.75} aria-hidden="true" /> Descargar ingresos, gastos y utilidad CSV</a>
  </section>;
}
