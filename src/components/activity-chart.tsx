"use client";

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export function ActivityChart({ data }: { data: Array<{ label: string; count: number }> }) {
  if (data.every((point) => point.count === 0)) {
    return <div className="chart-empty"><span className="chart-empty-lines" aria-hidden="true" /><p>Aún no hay actividad en este período.</p><span>Los accesos del equipo aparecerán aquí.</span></div>;
  }

  return <div className="activity-chart" role="img" aria-label={`Actividad de los últimos siete días. ${data.map((point) => `${point.label}: ${point.count} eventos`).join(". ")}`}>
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <AreaChart data={data} margin={{ top: 12, right: 12, left: -25, bottom: 0 }} accessibilityLayer>
        <defs><linearGradient id="activity-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#E11D48" stopOpacity={0.25} /><stop offset="95%" stopColor="#E11D48" stopOpacity={0} /></linearGradient></defs>
        <CartesianGrid stroke="var(--line)" strokeDasharray="3 5" vertical={false} />
        <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: "#94A3B8", fontSize: 14 }} tickMargin={14} />
        <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fill: "#94A3B8", fontSize: 14 }} tickMargin={10} />
        <Tooltip contentStyle={{ background: "#101823", border: "1px solid #334155", borderRadius: 10, color: "#F1F5F9", fontSize: 14 }} labelStyle={{ color: "#94A3B8", marginBottom: 6 }} formatter={(value) => [value, "Eventos"]} cursor={{ stroke: "#64748b", strokeDasharray: "4 4" }} />
        <Area type="monotone" dataKey="count" stroke="#F43F5E" strokeWidth={2.5} fill="url(#activity-fill)" activeDot={{ r: 5, strokeWidth: 3, stroke: "#192231" }} isAnimationActive={false} />
      </AreaChart>
    </ResponsiveContainer>
  </div>;
}
