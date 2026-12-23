import { getFinancialSummary } from "@/services/financial-summary";
import type { AuthContext } from "@/lib/auth/types";
import { AppError } from "@/lib/errors";
import { CalendarDays, Download, Filter, Info, Receipt, TrendingDown, TrendingUp, Wallet } from "lucide-react";
import { MetricCard } from "@/components/metric-card";
import { Pill } from "@/components/status-pill";
import { formatCivilDate, plural, formatMoney } from "@/lib/format";

export async function FinancialSummary({
  ctx,
  from,
  to,
  action,
}: {
  ctx: AuthContext;
  from: string;
  to: string;
  action?: string;
}) {
  if (ctx.user.role !== "ADMIN") return null;
  let data: Awaited<ReturnType<typeof getFinancialSummary>>;
  try {
    data = await getFinancialSummary(ctx, from, to);
  } catch (error) {
    if (error instanceof AppError)
      return (
        <p role="alert">
          {error.message}{" "}
          <a className="record-link" href={action ?? "/reportes"}>
            Restablecer fechas
          </a>
        </p>
      );
    throw error;
  }
  return (
    <section className="card report-card fin-summary" aria-label="Ingresos, gastos y utilidad">
      <header className="fin-head">
        <div>
          <h2>Ingresos, gastos y utilidad</h2>
          <p className="fin-sub">Resumen financiero del gimnasio según el rango de fechas seleccionado</p>
        </div>
        {action && (
          <form method="get" action={action} className="fin-range">
            <label>
              Desde
              <input className="input" type="date" name="from" defaultValue={from} required />
            </label>
            <label>
              Hasta
              <input className="input" type="date" name="to" defaultValue={to} required />
            </label>
            <button className="button button-primary">
              <Filter size={18} strokeWidth={1.75} aria-hidden="true" /> Aplicar fechas
            </button>
          </form>
        )}
      </header>
      <p className="fin-period">
        <span className="fin-chip">
          <CalendarDays size={16} strokeWidth={1.75} aria-hidden="true" /> Período: {formatCivilDate(from)} –{" "}
          {formatCivilDate(to)}
        </span>
        <span>· Todo el gimnasio · Solo se aplica el rango de fechas</span>
      </p>
      <div className="metric-grid">
        <MetricCard
          icon={TrendingUp}
          label="Ingresos netos"
          value={<>{formatMoney(data.income)}</>}
          caption={
            <>
              Membresías {formatMoney(data.memberships)} · Ventas {formatMoney(data.sales)}
            </>
          }
        />
        <MetricCard
          icon={Wallet}
          tone="warn"
          label="Reintegros"
          value={<>{formatMoney(data.refunds)}</>}
          caption="Anulaciones y devoluciones"
        />
        <MetricCard
          icon={Receipt}
          tone="bad"
          label="Gastos vigentes"
          value={<>{formatMoney(data.expenses)}</>}
          caption={<>{plural(data.categories.length, "categoría registrada", "categorías registradas")}</>}
        />
        <MetricCard
          icon={Number(data.profit) < 0 ? TrendingDown : TrendingUp}
          tone={Number(data.profit) < 0 ? "bad" : "ok"}
          trend={Number(data.profit) < 0 ? "loss" : "gain"}
          label="Utilidad neta"
          value={<>{formatMoney(data.profit)}</>}
          caption="Fórmula: Ingresos – Reintegros – Gastos"
        />
      </div>
      {!!data.categories.length && (
        <div className="chips" aria-label="Gastos por categoría">
          {data.categories.map((c) => (
            <Pill key={c.category} dot={false}>
              {c.category}: {formatMoney(c.amount)}
            </Pill>
          ))}
        </div>
      )}
      <p className="fin-note">
        <Info size={20} strokeWidth={1.75} aria-hidden="true" />
        <span>
          Cálculo de utilidad: ingresos confirmados menos reintegros y gastos pagados vigentes. No incluye movimientos
          de caja ni costo de inventario no registrado como gasto. Las anulaciones excluyen el gasto de su período
          original.
        </span>
      </p>
      <a
        className="button button-outline button-default"
        href={`/api/reports?${new URLSearchParams({ view: "financial", from, to })}`}
      >
        <Download size={16} strokeWidth={1.75} aria-hidden="true" /> Descargar ingresos, gastos y utilidad CSV
      </a>
    </section>
  );
}
