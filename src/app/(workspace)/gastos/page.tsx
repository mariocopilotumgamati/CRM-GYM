import { formatDate, plural } from "@/lib/format";
import { randomUUID } from "node:crypto";
import { Banknote, Calendar, Landmark, Layers, Receipt, Tag, TrendingDown, User } from "lucide-react";
import { requireRole } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { todayGuatemala } from "@/lib/membership-rules";
import { publicError } from "@/lib/errors";
import { getExpenses } from "@/services/expenses";
import { RecordForm } from "@/components/record-form";
import { ExpenseDrawer } from "@/components/expense-drawer";
import { ExportButton } from "@/components/export-button";
import { EmptyState } from "@/components/empty-state";
import { MetricCard } from "@/components/metric-card";
import { Pill } from "@/components/status-pill";
import { DataTable } from "@/components/data-table";

const SUGGESTED = ["Alquiler", "Servicios", "Salarios", "Mantenimiento", "Equipo", "Publicidad", "Insumos", "Otros"];
const shift = (date: string, days: number) =>
  new Date(new Date(`${date}T00:00:00Z`).getTime() + days * 86400000).toISOString().slice(0, 10);
const lastDay = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);

export default async function Expenses({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const ctx = await requireRole(["ADMIN"]);
  const params = await searchParams;
  const today = todayGuatemala(),
    from = params.from ?? `${today.slice(0, 7)}-01`,
    to = params.to ?? today;
  let data: Awaited<ReturnType<typeof getExpenses>>;
  try {
    data = await getExpenses(ctx, from, to, params);
  } catch (error) {
    return (
      <>
        <p role="alert">{publicError(error).error}</p>
        <a className="record-link" href="/gastos">
          Restablecer filtros
        </a>
      </>
    );
  }
  const known = await getDb().expense.findMany({
    where: { gymId: ctx.gym.id },
    distinct: ["category"],
    select: { category: true },
    orderBy: { category: "asc" },
    take: 30,
  });
  const categories = [...new Set([...SUGGESTED, ...known.map((k) => k.category)])].slice(0, 20);

  const f = data.filters;
  const href = (changes: Record<string, string | number>) =>
    `/gastos?${new URLSearchParams(
      Object.entries({ from, to, category: f.category, method: f.method, status: f.status, page: "1", ...changes })
        .filter(([, v]) => v !== "")
        .map(([k, v]) => [k, String(v)]),
    )}`;
  const [y, m] = today.split("-").map(Number);
  const prev = m === 1 ? [y - 1, 12] : [y, m - 1];
  const periods = [
    { label: "Hoy", from: today, to: today },
    { label: "Este mes", from: `${today.slice(0, 7)}-01`, to: today },
    { label: "Mes pasado", from: `${prev[0]}-${String(prev[1]).padStart(2, "0")}-01`, to: lastDay(prev[0], prev[1]) },
    { label: "30 días", from: shift(today, -29), to: today },
  ];
  const total = Number(data.total);
  const top = [...data.totals].sort((a, b) => Number(b.amount) - Number(a.amount))[0];
  const money = (v: string) => `Q ${v}`;

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Gastos</h1>
          <p>Pagos realizados · Administración</p>
        </div>
        <div className="page-actions">
          <ExportButton kind="expenses" query={`?from=${from}&to=${to}`} />
          <ExpenseDrawer requestKey={randomUUID()} today={today} categories={categories} />
        </div>
      </div>
      <p className="record-help">
        Este registro clasifica gastos; no retira ni reintegra efectivo. Si el pago salió de caja, registra su salida en
        Caja una sola vez. La utilidad resta únicamente gastos vigentes, nunca CashMovement.
      </p>

      <div className="metric-grid">
        <MetricCard
          heading
          icon={TrendingDown}
          tone="bad"
          label="Gastos vigentes del período"
          value={<>Q {data.total}</>}
        />
        <MetricCard icon={Layers} label="Registros con estos filtros" value={data.count} />
        <MetricCard
          icon={Tag}
          tone="warn"
          label="Categoría con más gasto"
          value={top ? top.category : "—"}
          caption={top ? money(top.amount) : undefined}
        />
      </div>

      <section className="card filter-panel" aria-label="Filtros de gastos">
        <div className="chips" role="group" aria-label="Período">
          {periods.map((p) => (
            <a
              key={p.label}
              className="chip"
              href={href({ from: p.from, to: p.to })}
              aria-current={from === p.from && to === p.to ? "true" : undefined}
            >
              {p.label}
            </a>
          ))}
        </div>
        <form method="get" className="filter-row">
          <input type="hidden" name="method" value={f.method} />
          <input type="hidden" name="status" value={f.status} />
          <label className="field">
            <span>Desde</span>
            <input className="input" name="from" type="date" defaultValue={from} required />
          </label>
          <label className="field">
            <span>Hasta</span>
            <input className="input" name="to" type="date" defaultValue={to} required />
          </label>
          <label className="field">
            <span>Categoría exacta</span>
            <input
              className="input"
              name="category"
              list="expense-categories"
              maxLength={80}
              defaultValue={f.category}
              placeholder="Todas"
            />
          </label>
          <datalist id="expense-categories">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <button className="button button-primary button-default" type="submit">
            Filtrar
          </button>
        </form>
        <div className="filter-groups">
          <div className="chips" role="group" aria-label="Método">
            {(
              [
                ["", "Todos los métodos"],
                ["CASH", "Efectivo"],
                ["TRANSFER", "Transferencia"],
              ] as const
            ).map(([v, l]) => (
              <a key={v} className="chip" href={href({ method: v })} aria-current={f.method === v ? "true" : undefined}>
                {l}
              </a>
            ))}
          </div>
          <div className="chips" role="group" aria-label="Estado">
            {(
              [
                ["active", "Vigentes"],
                ["voided", "Anulados"],
                ["all", "Todos"],
              ] as const
            ).map(([v, l]) => (
              <a key={v} className="chip" href={href({ status: v })} aria-current={f.status === v ? "true" : undefined}>
                {l}
              </a>
            ))}
          </div>
        </div>
      </section>

      {!!data.totals.length && (
        <section className="card record-card" aria-label="Gasto por categoría">
          <h2>Por categoría</h2>
          <div className="bar-list">
            {[...data.totals]
              .sort((a, b) => Number(b.amount) - Number(a.amount))
              .map((t) => {
                const pct = total ? Math.round((Number(t.amount) / total) * 100) : 0;
                return (
                  <div className="bar-row" key={t.category}>
                    <span className="bar-label">
                      <Tag size={13} strokeWidth={1.75} aria-hidden="true" />
                      {t.category}
                    </span>
                    <span className="bar-track" aria-hidden="true">
                      <i style={{ width: `${pct}%` }} />
                    </span>
                    <strong className="money">Q {t.amount}</strong>
                    <small>{pct}%</small>
                  </div>
                );
              })}
          </div>
        </section>
      )}

      {data.rows.length ? (
        <DataTable label="Gastos del período" card stack>
          <thead>
            <tr>
              <th>Pago / responsable</th>
              <th>Categoría / descripción</th>
              <th>Importe / método</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row) => (
              <tr key={row.id}>
                <td>
                  <span className="meta-line">
                    <Calendar size={14} strokeWidth={1.75} aria-hidden="true" />
                    {formatDate(row.paidAt)}
                  </span>
                  <span className="meta-line">
                    <User size={14} strokeWidth={1.75} aria-hidden="true" />
                    {row.createdBy.name}
                  </span>
                </td>
                <td>
                  <Pill tone="info" dot={false}>
                    {row.category}
                  </Pill>
                  <br />
                  {row.description}
                </td>
                <td>
                  <strong className="money">Q {row.amount.toFixed(2)}</strong>
                  <span className="meta-line">
                    {row.method === "CASH" ? (
                      <Banknote size={14} strokeWidth={1.75} aria-hidden="true" />
                    ) : (
                      <Landmark size={14} strokeWidth={1.75} aria-hidden="true" />
                    )}
                    {row.method === "CASH" ? "Efectivo" : "Transferencia"}
                  </span>
                </td>
                <td>
                  {row.voidedAt ? (
                    <Pill tone="bad">Anulado: {row.voidReason}</Pill>
                  ) : (
                    <details>
                      <summary>Anular gasto</summary>
                      <p>Corrige un registro; no confirma un reintegro ni modifica caja.</p>
                      <RecordForm
                        operation="expense-void"
                        hidden={{ id: row.id, requestKey: randomUUID() }}
                        fields={[
                          { name: "reason", label: "Motivo (mínimo 10 caracteres)", required: true, maxLength: 500 },
                        ]}
                        submit="Confirmar anulación"
                      />
                    </details>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </DataTable>
      ) : (
        <EmptyState
          kind="filtered"
          clearHref="/gastos"
          icon={Receipt}
          title="Sin gastos en este período"
          hint="Cambia el período o los filtros, o registra un gasto con «Nuevo gasto»."
        />
      )}
      <p className="record-help">
        {plural(data.count, "resultado")} · Página {f.page}
      </p>
      <nav className="page-actions" aria-label="Páginas de gastos">
        {f.page > 1 && (
          <a className="button button-outline button-default" href={href({ page: f.page - 1 })}>
            Anterior
          </a>
        )}
        {f.page * 25 < data.count && (
          <a className="button button-outline button-default" href={href({ page: f.page + 1 })}>
            Siguiente
          </a>
        )}
      </nav>
    </>
  );
}
