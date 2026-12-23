"use client";

import { useState } from "react";
import { Area, AreaChart, CartesianGrid, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { buildReportChartData, type ReportChartWindow } from "@/lib/report-chart";

type Series = "income" | "attendance";

const windows: Array<{ value: ReportChartWindow; label: string }> = [
  { value: 7, label: "7 días" },
  { value: 30, label: "30 días" },
  { value: 90, label: "90 días" },
  { value: "all", label: "Todo" },
];

const shortDate = new Intl.DateTimeFormat("es-GT", {
  day: "2-digit",
  month: "short",
  timeZone: "UTC",
});
const fullDate = new Intl.DateTimeFormat("es-GT", {
  day: "2-digit",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const compactNumber = new Intl.NumberFormat("es-GT", {
  notation: "compact",
  maximumFractionDigits: 1,
});
const wholeNumber = new Intl.NumberFormat("es-GT");
const currency = new Intl.NumberFormat("es-GT", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function formatDay(value: string, formatter: Intl.DateTimeFormat) {
  return formatter.format(new Date(`${value}T00:00:00.000Z`));
}

export function ReportsDashboardChart({
  daily,
  attendance,
  from,
  to,
}: {
  daily: Array<{ day: string; amount: string }>;
  attendance: Array<{ day: string; visits: number; customers: number }>;
  from: string;
  to: string;
}) {
  const [series, setSeries] = useState<Series>("income");
  const [window, setWindow] = useState<ReportChartWindow>(30);
  const points = buildReportChartData(daily, attendance, from, to, window);
  const hasData = points.some((point) =>
    series === "income" ? point.amount !== 0 : point.visits !== 0 || point.customers !== 0,
  );

  return (
    <div className="report-chart">
      <div className="report-chart-controls">
        <div className="report-chart-control" role="group" aria-label="Datos del gráfico">
          <button
            type="button"
            className={series === "income" ? "report-chart-toggle is-active" : "report-chart-toggle"}
            aria-pressed={series === "income"}
            onClick={() => setSeries("income")}
          >
            Ingresos
          </button>
          <button
            type="button"
            className={series === "attendance" ? "report-chart-toggle is-active" : "report-chart-toggle"}
            aria-pressed={series === "attendance"}
            onClick={() => setSeries("attendance")}
          >
            Asistencia
          </button>
        </div>
        <div className="report-chart-control report-chart-windows" role="group" aria-label="Período del gráfico">
          {windows.map((option) => (
            <button
              key={option.value}
              type="button"
              className={window === option.value ? "report-chart-toggle is-active" : "report-chart-toggle"}
              aria-pressed={window === option.value}
              onClick={() => setWindow(option.value)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>
      {hasData ? (
        <div
          className="report-chart-plot"
          role="img"
          aria-label={
            series === "income"
              ? `Ingresos netos diarios confirmados, del ${formatDay(points[0].day, fullDate)} al ${formatDay(points.at(-1)!.day, fullDate)}.`
              : `Visitas y clientes atendidos por día, del ${formatDay(points[0].day, fullDate)} al ${formatDay(points.at(-1)!.day, fullDate)}.`
          }
        >
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <AreaChart data={points} margin={{ top: 12, right: 12, left: 0, bottom: 0 }} accessibilityLayer>
              <defs>
                <linearGradient id="report-income-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="var(--accent)" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="report-attendance-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--chart-2)" stopOpacity={0.22} />
                  <stop offset="95%" stopColor="var(--chart-2)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="var(--line)" strokeDasharray="3 5" vertical={false} />
              <XAxis
                dataKey="day"
                axisLine={false}
                tickLine={false}
                tick={{ fill: "var(--muted)", fontSize: 12 }}
                tickMargin={12}
                minTickGap={24}
                tickFormatter={(value: string) => formatDay(value, shortDate)}
              />
              <YAxis
                allowDecimals={series === "income"}
                axisLine={false}
                tickLine={false}
                width={60}
                tick={{ fill: "var(--muted)", fontSize: 12 }}
                tickFormatter={(value: number) =>
                  series === "income" ? `Q${compactNumber.format(value)}` : compactNumber.format(value)
                }
              />
              <Tooltip
                contentStyle={{
                  background: "var(--panel)",
                  border: "1px solid var(--line)",
                  borderRadius: 10,
                  color: "var(--text)",
                  fontSize: 13,
                }}
                labelStyle={{ color: "var(--muted)", marginBottom: 6 }}
                labelFormatter={(value) => formatDay(String(value), fullDate)}
                formatter={(value, name) => [
                  series === "income"
                    ? `Q ${currency.format(Number(value ?? 0))}`
                    : wholeNumber.format(Number(value ?? 0)),
                  String(name),
                ]}
                cursor={{ stroke: "var(--muted)", strokeDasharray: "4 4" }}
              />
              {series === "income" ? (
                <Area
                  type="monotone"
                  dataKey="amount"
                  name="Ingresos netos"
                  stroke="var(--accent)"
                  strokeWidth={2.5}
                  fill="url(#report-income-fill)"
                  activeDot={{ r: 5, strokeWidth: 3, stroke: "var(--panel)" }}
                  isAnimationActive={false}
                />
              ) : (
                <>
                  <Area
                    type="monotone"
                    dataKey="visits"
                    name="Visitas"
                    stroke="var(--chart-2)"
                    strokeWidth={2.5}
                    fill="url(#report-attendance-fill)"
                    activeDot={{ r: 5, strokeWidth: 3, stroke: "var(--panel)" }}
                    isAnimationActive={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="customers"
                    name="Clientes únicos"
                    stroke="var(--chart-3)"
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 4 }}
                    isAnimationActive={false}
                  />
                </>
              )}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="report-chart-empty" role="status">
          <span>
            {series === "income" ? "Sin ingresos confirmados en este período." : "Sin asistencias en este período."}
          </span>
          <small>Los filtros de fecha y empleado se aplican también a estas cifras.</small>
        </div>
      )}
      <p className="report-chart-note">
        Ingresos netos = cobros confirmados menos reintegros; no incluye pendientes. La asistencia aplica fecha y
        empleado; método y búsqueda filtran únicamente los cobros.
      </p>
    </div>
  );
}
