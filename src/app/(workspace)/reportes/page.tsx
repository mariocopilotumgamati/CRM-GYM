import { formatDateTime, plural, formatMoney } from "@/lib/format";
import {
  Activity,
  Banknote,
  CalendarDays,
  CreditCard,
  Download,
  Landmark,
  Search,
  Tag,
  UsersRound,
} from "lucide-react";
import { getCashClosingReport } from "@/services/cash-corrections";
import { requireRole } from "@/lib/auth/session";
import { getCommercialReport } from "@/services/reports";
import { todayGuatemala } from "@/lib/membership-rules";
import { AppError } from "@/lib/errors";
import { reportFilters, REPORT_PAGE_SIZE } from "@/lib/report-filters";
import { PrintButton } from "@/components/print-button";
import { AutoFilterForm } from "@/components/auto-filter-form";
import { delta } from "@/lib/trend";
import { ReportsDashboardChart } from "@/components/reports-dashboard-chart-lazy";
import { Fold } from "@/components/fold";
import { HeroSummary } from "@/components/hero-summary";
import { FinancialSummary } from "@/components/financial-summary";
import { MetricCard, MetricRow } from "@/components/metric-card";
import { Pill } from "@/components/status-pill";
import { DataTable } from "@/components/data-table";
import { listEmployeeNames } from "@/services/employees";

function shiftDate(date: string, days: number) {
  const value = new Date(`${date}T00:00:00.000Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

function displayDate(date: string) {
  return new Date(`${date}T00:00:00.000Z`).toLocaleDateString("es-GT", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export default async function Reports({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requireRole(["ADMIN"]);
  const params = await searchParams;
  const today = todayGuatemala();
  const from = params.from ?? `${today.slice(0, 7)}-01`;
  const to = params.to ?? today;
  let data: Awaited<ReturnType<typeof getCommercialReport>>;
  let closings: Awaited<ReturnType<typeof getCashClosingReport>>;
  let filters: ReturnType<typeof reportFilters>;
  let closingPage: number;

  try {
    filters = reportFilters(params);
    closingPage = reportFilters({ page: params.closingPage }).page;
    [data, closings] = await Promise.all([
      getCommercialReport(ctx, from, to, filters),
      getCashClosingReport(ctx, from, to, { ...filters, page: closingPage }),
    ]);
  } catch (error) {
    if (error instanceof AppError) {
      return (
        <div className="reports">
          <p role="alert">{error.message}</p>
          <a className="record-link" href="/reportes">
            Restablecer filtros
          </a>
        </div>
      );
    }
    throw error;
  }

  const employees = await listEmployeeNames(ctx);
  const query = new URLSearchParams({
    from,
    to,
    employee: filters.employee,
    method: filters.method,
    q: filters.q,
  });
  const pageLink = (page: number) =>
    `/reportes?${new URLSearchParams({
      ...Object.fromEntries(query),
      page: String(page),
    })}`;
  const filterLink = (rangeFrom: string, rangeTo: string) => {
    const next = new URLSearchParams(query);
    next.set("from", rangeFrom);
    next.set("to", rangeTo);
    return `/reportes?${next}`;
  };
  const closePageLink = (page: number) => {
    const next = new URLSearchParams(query);
    next.set("closingPage", String(page));
    return `/reportes?${next}`;
  };
  const quickRanges = [
    { label: "Hoy", from: today, to: today },
    { label: "7 días", from: shiftDate(to, -6), to },
    { label: "30 días", from: shiftDate(to, -29), to },
    { label: "90 días", from: shiftDate(to, -89), to },
    { label: "Mes", from: `${to.slice(0, 7)}-01`, to },
  ];
  const rankedEmployees = [...data.employees].sort(
    (left, right) => Number(right.amount) - Number(left.amount) || left.name.localeCompare(right.name, "es"),
  );
  // Comparación con el período anterior de la misma duración y filtros; sin base no hay porcentaje.
  const versus = `vs ${displayDate(data.previous.from.toISOString().slice(0, 10))} – ${displayDate(data.previous.to.toISOString().slice(0, 10))}`;
  const compare = (now: number, before: number) => {
    const d = delta(now, before);
    return d ? { ...d, versus, good: d.direction === "flat" ? null : d.direction === "up" } : undefined;
  };
  const employeeMax = Math.max(0, ...rankedEmployees.map((employee) => Math.abs(Number(employee.amount))));

  return (
    <div className="reports report-dashboard">
      <div className="page-heading report-heading">
        <div>
          <h1>Reportes comerciales</h1>
          <p className="report-heading-description">Ingresos, asistencia y operación del gimnasio en un solo lugar.</p>
          <p className="report-active-filters">
            <CalendarDays size={15} aria-hidden="true" />
            {displayDate(from)} – {displayDate(to)}
            <span>·</span>
            {employees.find((employee) => employee.id === filters.employee)?.name ??
              (filters.employee ? "Sin coincidencias" : "Todos los empleados")}
            <span>·</span>
            {filters.method === "CASH"
              ? "Efectivo"
              : filters.method === "TRANSFER"
                ? "Transferencia"
                : "Todos los métodos"}
            {filters.q && (
              <>
                <span>·</span>“{filters.q}”
              </>
            )}
          </p>
        </div>
        <div className="report-header-actions no-print">
          <a className="button button-outline" href={`/api/reports?${query}`}>
            <Download size={16} aria-hidden="true" /> Descargar detalle CSV
          </a>
          <PrintButton />
        </div>
      </div>

      <HeroSummary
        label="Ingresos con tus filtros"
        value={formatMoney(data.total)}
        sub={`Bruto ${formatMoney(data.gross)} · Reintegros ${formatMoney(data.refunds)}`}
      />

      <Fold title="Filtros" hint="Fechas, empleado y método">
        <section className="card report-filter-card no-print" aria-label="Filtros de reportes">
          <AutoFilterForm action="/reportes" className="report-filters">
            <div className="report-filter-grid">
              <label>
                Desde
                <input className="input" type="date" name="from" defaultValue={from} required />
              </label>
              <label>
                Hasta
                <input className="input" type="date" name="to" defaultValue={to} required />
              </label>
              <label>
                Empleado
                <select aria-label="Empleado" className="input" name="employee" defaultValue={filters.employee}>
                  <option value="">Todos</option>
                  {employees.map((employee) => (
                    <option key={employee.id} value={employee.id}>
                      {employee.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Método de pago
                <select aria-label="Método de pago" className="input" name="method" defaultValue={filters.method}>
                  <option value="">Todos</option>
                  <option value="CASH">Efectivo</option>
                  <option value="TRANSFER">Transferencia</option>
                </select>
              </label>
              <label className="report-search-field">
                Buscar cobro, turno o empleado
                <span className="report-search-input">
                  <Search size={17} aria-hidden="true" />
                  <input className="input" name="q" maxLength={100} defaultValue={filters.q} />
                </span>
              </label>
            </div>
            <div className="report-filter-footer">
              <nav className="report-quick-ranges" aria-label="Rangos rápidos">
                <span>Período:</span>
                {quickRanges.map((range) => (
                  <a
                    key={range.label}
                    className={
                      from === range.from && to === range.to ? "report-range-chip is-active" : "report-range-chip"
                    }
                    href={filterLink(range.from, range.to)}
                    aria-current={from === range.from && to === range.to ? "date" : undefined}
                  >
                    {range.label}
                  </a>
                ))}
              </nav>
              <div className="report-filter-actions">
                <a className="button button-outline" href="/reportes">
                  Restablecer filtros
                </a>
                <button type="submit" className="button button-primary">
                  Aplicar filtros
                </button>
              </div>
            </div>
          </AutoFilterForm>
        </section>
      </Fold>

      <nav className="section-nav no-print" aria-label="Secciones del reporte">
        <a className="chip" href="#resumen">
          Resumen
        </a>
        <a className="chip" href="#grafica">
          Comportamiento
        </a>
        <a className="chip" href="#movimientos">
          Movimientos
        </a>
        <a className="chip" href="#cierres">
          Cierres de caja
        </a>
      </nav>
      <FinancialSummary ctx={ctx} from={from} to={to} />
      <section id="resumen" className="metric-grid" aria-label="Resumen del período">
        <MetricCard
          heading
          icon={Activity}
          tone="accent"
          label="Ingresos con tus filtros"
          value={<>{formatMoney(data.total)}</>}
          caption="Cobros confirmados menos reintegros, según empleado, método y búsqueda"
          change={compare(Number(data.total), Number(data.previous.total))}
        >
          <MetricRow label="Bruto" value={<>{formatMoney(data.gross)}</>} />
          <MetricRow label="Reintegros" value={<>{formatMoney(data.refunds)}</>} />
        </MetricCard>
        <MetricCard
          heading
          icon={CreditCard}
          label="Cobros por método"
          caption={<>Efectivo sin turno: {formatMoney(data.unassigned)}</>}
        >
          <MetricRow icon={Banknote} label="Efectivo" value={<>{formatMoney(data.cash)}</>} />
          <MetricRow icon={CreditCard} label="Transferencias" value={<>{formatMoney(data.transfer)}</>} />
        </MetricCard>
        <MetricCard
          heading
          icon={UsersRound}
          label="Asistencia"
          value={<>{plural(data.visits, "visita")}</>}
          change={compare(data.visits, data.previous.visits)}
          caption={
            <>
              {plural(data.attended, "cliente único atendido", "clientes únicos atendidos")} · excepciones autorizadas
              incluidas
            </>
          }
        />
        <MetricCard
          heading
          icon={Tag}
          tone="warn"
          label="Descuentos otorgados"
          value={<>{formatMoney(data.discounts)}</>}
          caption="Promociones de ventas y membresías con cobro confirmado"
        />
        <MetricCard
          heading
          icon={UsersRound}
          tone="ok"
          label="Membresías activas"
          value={data.active}
          caption={
            <>
              {plural(data.expired, "vencida")} · {plural(data.customers ?? 0, "cliente nuevo", "clientes nuevos")} en
              todo el gimnasio durante el período
            </>
          }
        />
      </section>
      <p className="report-pending-note">
        <span aria-hidden="true">i</span>
        {data.pending} pagos pendientes de ambas fuentes, sin filtrar por fechas; excluidos de ingresos.
      </p>

      <Fold title="Comportamiento y empleados" hint="Gráfica, cobros por empleado y productos">
        <div className="report-dashboard-grid">
          <section id="grafica" className="card report-card report-chart-card">
            <div className="report-card-heading">
              <div>
                <h2>Comportamiento del período</h2>
                <p>Explora ingresos confirmados o actividad diaria sin mezclar sus filtros.</p>
              </div>
              <span className="report-period-badge">
                {displayDate(from)} – {displayDate(to)}
              </span>
            </div>
            <ReportsDashboardChart daily={data.daily} attendance={data.attendance} from={from} to={to} />
            <details className="report-data-details">
              <summary>Ver visitas diarias y clientes atendidos</summary>
              <p>Atendidos = clientes únicos con asistencia; no cuenta intentos denegados.</p>
              <DataTable label="Visitas diarias" compact stack>
                <thead>
                  <tr>
                    <th>Fecha Guatemala</th>
                    <th>Visitas</th>
                    <th>Clientes únicos</th>
                  </tr>
                </thead>
                <tbody>
                  {data.attendance.map((day) => (
                    <tr key={day.day}>
                      <td>{day.day}</td>
                      <td data-label="Visitas">{day.visits}</td>
                      <td data-label="Clientes únicos">{day.customers}</td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
              {!data.attendance.length && <p>Sin asistencias en este período.</p>}
            </details>
            <details className="report-data-details">
              <summary>Ver ingresos netos por día</summary>
              <DataTable label="Ingresos netos por día" compact>
                <thead>
                  <tr>
                    <th>Fecha Guatemala</th>
                    <th>Ingresos netos</th>
                  </tr>
                </thead>
                <tbody>
                  {data.daily.map((day) => (
                    <tr key={day.day}>
                      <td>{day.day}</td>
                      <td>{formatMoney(day.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </DataTable>
              {!data.daily.length && <p>No hay ingresos confirmados en este período.</p>}
            </details>
          </section>

          <section className="card report-card report-employee-card">
            <div className="report-card-heading">
              <div>
                <h2>Cobros por empleado</h2>
                <p>Importes netos por responsable del cobro.</p>
              </div>
            </div>
            {rankedEmployees.length ? (
              <div className="report-ranking-list">
                {rankedEmployees.map((employee, index) => {
                  const percentage = employeeMax
                    ? Math.min(100, (Math.abs(Number(employee.amount)) / employeeMax) * 100)
                    : 0;
                  return (
                    <div className="report-ranking-row" key={`${employee.name}-${index}`}>
                      <div className="report-ranking-heading">
                        <span className="report-ranking-name">{employee.name}</span>
                        <strong>{formatMoney(employee.amount)}</strong>
                      </div>
                      <div className="report-ranking-meta">{employee.count} movimientos</div>
                      <div className="report-ranking-track" aria-hidden="true">
                        <span style={{ width: `${percentage}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="report-empty">Sin cobros para los filtros seleccionados.</p>
            )}
            <div className="report-shift-block">
              <h3>Cobros y ventas por turno</h3>
              <p>Reintegros atribuidos al empleado original y al turno del reintegro; transferencias sin turno.</p>
              {data.shifts.length ? (
                <div className="report-scroll-list">
                  {data.shifts.map((shift) => (
                    <div className="report-shift-row" key={shift.id}>
                      <span>
                        {shift.id}
                        <small>{shift.count} movimientos</small>
                      </span>
                      <strong>{formatMoney(shift.amount)}</strong>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="report-empty">Sin movimientos por turno.</p>
              )}
            </div>
          </section>
        </div>

        <div className="report-lower-grid">
          <section className="card report-card">
            <div className="report-card-heading">
              <div>
                <h2>Productos vendidos</h2>
                <p>Unidades netas: ventas menos devoluciones.</p>
              </div>
            </div>
            {data.products.length ? (
              <div className="report-product-list">
                {data.products.map((product, index) => (
                  <div className="report-product-row" key={`${product.name}-${index}`}>
                    <span className="report-product-index">{index + 1}</span>
                    <span className="report-product-name">{product.name}</span>
                    <strong>
                      {product.quantity} <small>unid.</small>
                    </strong>
                  </div>
                ))}
              </div>
            ) : (
              <p className="report-empty">Sin ventas de productos en este período.</p>
            )}
          </section>
          <section className="card report-card report-export-card">
            <div className="report-card-heading">
              <div>
                <h2>Cierres de caja</h2>
                <p>Original y corrección vigente, filtrados por fecha del cierre original.</p>
              </div>
            </div>
            <p className="report-closing-summary">
              {plural(closings.length, "cierre")} en la página {closingPage}. Las correcciones no alteran ingresos ni
              egresos.
            </p>
            <a className="report-detail-link" href="#cierres">
              Consultar detalle de cierres <span aria-hidden="true">↓</span>
            </a>
          </section>
        </div>
      </Fold>
      <Fold title="Detalle y cierres de caja" hint="Movimientos y cierres del período">
        <section id="movimientos" className="card report-detail-card" aria-labelledby="report-transactions-title">
          <div className="report-detail-heading">
            <div>
              <h2 id="report-transactions-title">Detalle de movimientos</h2>
              <p>
                {data.rowCount} resultados · Página {data.page} de{" "}
                {Math.max(1, Math.ceil(data.rowCount / REPORT_PAGE_SIZE))} · {REPORT_PAGE_SIZE} por página. El CSV
                contiene todo el detalle, no solo esta página.
              </p>
            </div>
          </div>
          <DataTable label="Detalle de movimientos" stack>
            <thead>
              <tr>
                <th>Fecha Guatemala / ID</th>
                <th>Concepto / original</th>
                <th>Empleado</th>
                <th>Método</th>
                <th className="num">GTQ</th>
                <th>Turno</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row) => (
                <tr key={`${row.source}-${row.id}`}>
                  <td>
                    {formatDateTime(row.at)}
                    <br />
                    <span className="code-chip">{row.id}</span>
                  </td>
                  <td>
                    <Pill
                      tone={
                        /^(Anulación|Devolución)/.test(row.source)
                          ? "bad"
                          : row.source === "Membresía"
                            ? "info"
                            : "neutral"
                      }
                    >
                      {row.source}
                    </Pill>
                    <br />
                    <span className="code-chip">{row.originalId}</span>
                  </td>
                  <td data-label="Empleado">{row.employee.name}</td>
                  <td>
                    <span className="meta-line">
                      {row.method === "CASH" ? (
                        <Banknote size={14} strokeWidth={1.75} aria-hidden="true" />
                      ) : (
                        <Landmark size={14} strokeWidth={1.75} aria-hidden="true" />
                      )}
                      {row.method === "CASH" ? "Efectivo" : "Transferencia"}
                    </span>
                  </td>
                  <td className="num" data-label="Importe GTQ">
                    <strong className={`money${Number(row.amount) < 0 ? " money-neg" : ""}`}>{row.amount}</strong>
                  </td>
                  <td data-label="Turno">
                    {row.shift ? <span className="code-chip">{row.shift}</span> : <Pill tone="neutral">Sin turno</Pill>}
                  </td>
                </tr>
              ))}
            </tbody>
          </DataTable>
          {!data.rows.length && <p className="report-empty report-table-empty">Sin movimientos en esta página.</p>}
          <nav aria-label="Páginas de movimientos" className="report-pagination no-print">
            {data.page > 1 && (
              <a className="button button-outline" href={pageLink(data.page - 1)}>
                Anterior
              </a>
            )}
            {data.page * REPORT_PAGE_SIZE < data.rowCount && (
              <a className="button button-outline" href={pageLink(data.page + 1)}>
                Siguiente
              </a>
            )}
          </nav>
        </section>

        <section className="card report-detail-card" id="cierres" aria-labelledby="report-closings-title">
          <div className="report-detail-heading">
            <div>
              <h2 id="report-closings-title">Cierres del periodo: original y vigente</h2>
              <p>
                Filtrado por fecha del cierre original, empleado y búsqueda (turno o empleado); no aplica método. Se
                muestra la corrección vigente aunque sea posterior al periodo. Página {closingPage}, hasta 25 cierres.
              </p>
            </div>
            <a
              className="button button-outline no-print"
              href={`/api/reports?${new URLSearchParams({
                ...Object.fromEntries(query),
                view: "cash",
              })}`}
            >
              Descargar cierres CSV
            </a>
          </div>
          <DataTable label="Cierres del período" stack>
            <thead>
              <tr>
                <th>Turno / empleado</th>
                <th>Cierre original</th>
                <th>Esperado</th>
                <th>Contado original / vigente</th>
                <th>Diferencia original / vigente</th>
                <th>Corrección vigente</th>
              </tr>
            </thead>
            <tbody>
              {closings.map((shift) => (
                <tr key={shift.id}>
                  <td>
                    <span className="code-chip">{shift.id}</span>
                    <br />
                    {shift.employee}
                  </td>
                  <td data-label="Cierre original">{formatDateTime(shift.closedAt)}</td>
                  <td data-label="Esperado">{formatMoney(shift.expected)}</td>
                  <td data-label="Contado original / vigente">
                    {formatMoney(shift.originalCounted)} / {formatMoney(shift.counted)}
                  </td>
                  <td data-label="Diferencia original / vigente">
                    {formatMoney(shift.originalDifference)} /{" "}
                    <Pill tone={Number(shift.difference) === 0 ? "ok" : Number(shift.difference) < 0 ? "bad" : "warn"}>
                      {formatMoney(shift.difference)}
                    </Pill>
                  </td>
                  <td data-label="Corrección vigente">
                    {shift.revision ? (
                      `V${shift.revision} - ${shift.correctedBy} - ${formatDateTime(shift.correctedAt!)} - ${shift.reason}`
                    ) : (
                      <Pill tone="neutral">Sin correcciones</Pill>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </DataTable>
          {!closings.length && <p className="report-empty report-table-empty">No hay cierres en esta página.</p>}
          <nav aria-label="Páginas de cierres" className="report-pagination no-print">
            {closingPage > 1 && (
              <a className="button button-outline" href={closePageLink(closingPage - 1)}>
                Cierres anteriores
              </a>
            )}
            {closings.length === 25 && (
              <a className="button button-outline" href={closePageLink(closingPage + 1)}>
                Más cierres
              </a>
            )}
          </nav>
        </section>
      </Fold>
    </div>
  );
}
