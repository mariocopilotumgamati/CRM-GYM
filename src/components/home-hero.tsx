import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight, ArrowDownRight, ArrowUpRight, ChevronRight, ScanLine } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { delta } from "@/lib/trend";
import type { HomeOverview } from "@/lib/home-month";
import { formatMoney } from "@/lib/format";

const dayLabel = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString("es-GT", { day: "2-digit", month: "short", timeZone: "UTC" });
const monthLabel = (month: string) =>
  new Date(`${month}-01T12:00:00Z`).toLocaleDateString("es-GT", { month: "long", timeZone: "UTC" });

/** Curva suave entre puntos (control horizontal en el punto medio, sin sobrepasar los valores). */
function smoothPath(points: [number, number][]) {
  return points
    .map(([x, y], index) => {
      if (!index) return `M${x.toFixed(1)} ${y.toFixed(1)}`;
      const [px, py] = points[index - 1];
      const mid = (px + x) / 2;
      return `C${mid.toFixed(1)} ${py.toFixed(1)} ${mid.toFixed(1)} ${y.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
}

/**
 * Tarjeta destacada del dueño: ingresos confirmados del mes, variación contra el mismo tramo del mes anterior (solo si
 * hay base) y la curva acumulada día a día hasta hoy. Sin ingresos muestra un estado limpio, nunca una serie inventada.
 */
export function AdminHero({ data }: { data: HomeOverview }) {
  const elapsed = data.days.filter((day) => day.date <= data.today);
  const cumulative = elapsed.reduce<number[]>((list, day) => [...list, (list.at(-1) ?? 0) + Number(day.income)], []);
  const total = Number(data.income);
  const change = delta(total, Number(data.previous.income));
  const hasCurve = elapsed.length > 1 && total > 0;
  const width = 600,
    height = 150,
    top = 12,
    bottom = 8;
  const max = Math.max(...cumulative, 1);
  const points: [number, number][] = cumulative.map((value, index) => [
    (index / Math.max(1, cumulative.length - 1)) * width,
    height - bottom - (value / max) * (height - top - bottom),
  ]);
  const line = hasCurve ? smoothPath(points) : "";
  const last = points[points.length - 1];
  const ticks = [
    0,
    Math.floor((elapsed.length - 1) / 3),
    Math.floor(((elapsed.length - 1) * 2) / 3),
    elapsed.length - 1,
  ];
  return (
    <section className="hero-card home-hero" aria-label="Ingresos del mes">
      <div className="hero-top">
        <span className="hero-label">Ingresos del mes</span>
        <span className="hero-pill">{monthLabel(data.month)}</span>
      </div>
      <div className="hero-main">
        <strong className="hero-figure">{formatMoney(data.income)}</strong>
        {change && (
          <span className={`hero-trend${change.direction === "down" ? " is-down" : ""}`}>
            {change.direction === "down" ? (
              <ArrowDownRight size={14} aria-hidden="true" />
            ) : (
              <ArrowUpRight size={14} aria-hidden="true" />
            )}
            {change.text}
          </span>
        )}
      </div>
      <p className="hero-sub">
        {Number(data.previous.income) > 0
          ? `vs. el mismo corte de ${monthLabel(data.previous.from.slice(0, 7))}`
          : "Cobros confirmados menos reintegros"}
      </p>
      {hasCurve ? (
        <div
          className="hero-chart"
          role="img"
          aria-label={`Ingresos acumulados de ${monthLabel(data.month)}: Q ${data.income}`}
        >
          <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" focusable="false" aria-hidden="true">
            <defs>
              <linearGradient id="hero-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="var(--lime)" stopOpacity="0.28" />
                <stop offset="1" stopColor="var(--lime)" stopOpacity="0" />
              </linearGradient>
            </defs>
            {[0.25, 0.55, 0.85].map((fraction) => (
              <line
                key={fraction}
                x1="0"
                x2={width}
                y1={height * fraction}
                y2={height * fraction}
                stroke="rgba(226, 236, 229, 0.14)"
                strokeDasharray="3 5"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            <path d={`${line} L${width} ${height} L0 ${height} Z`} fill="url(#hero-fill)" />
            <path
              d={line}
              fill="none"
              stroke="var(--lime)"
              strokeWidth="2.25"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <span
            className="hero-dot"
            style={{ left: `${(last[0] / width) * 100}%`, top: `${(last[1] / height) * 100}%` }}
            aria-hidden="true"
          />
          <div className="hero-axis" aria-hidden="true">
            {ticks.map((index, position) => (
              <span key={`${index}-${position}`}>{dayLabel(elapsed[index].date)}</span>
            ))}
          </div>
        </div>
      ) : (
        <p className="hero-empty">Aún no hay cobros confirmados en este mes para dibujar la curva.</p>
      )}
    </section>
  );
}

/** Tarjeta destacada de recepción: visitas de hoy y acceso directo a registrar entrada. */
export function StaffHero({ visits, shiftOpen }: { visits: number; shiftOpen: boolean }) {
  return (
    <section className="hero-card home-hero" aria-label="Accesos de hoy">
      <div className="hero-top">
        <span className="hero-label">Accesos de hoy</span>
        <Link
          href="/caja"
          className="hero-pill"
          aria-label={shiftOpen ? "Caja abierta. Ver caja" : "Caja cerrada. Abrir caja"}
        >
          <span className={`hero-status${shiftOpen ? " is-on" : ""}`} aria-hidden="true" />
          {shiftOpen ? "Caja abierta" : "Abrir caja"}
        </Link>
      </div>
      <div className="hero-main">
        <strong className="hero-figure">{visits}</strong>
        <span className="hero-scan" aria-hidden="true">
          <ScanLine size={26} />
        </span>
      </div>
      <p className="hero-sub">{visits === 1 ? "entrada registrada por ti" : "entradas registradas por ti"}</p>
      <Link href="/acceso" className="hero-action">
        <span className="hero-action-label">
          <ScanLine size={19} aria-hidden="true" /> Registrar entrada
        </span>
        <ArrowRight size={19} aria-hidden="true" />
      </Link>
    </section>
  );
}

export type Tile = { href: string; label: string; icon: LucideIcon };
/** Accesos rápidos: tarjetas cuadradas con icono en caja salvia. */
export function QuickTiles({ tiles }: { tiles: Tile[] }) {
  return (
    <div className="quick-tiles">
      {tiles.map(({ href, label, icon: Icon }) => (
        <Link key={href} href={href} className="quick-tile">
          <span className="tile-icon">
            <Icon size={20} aria-hidden="true" />
          </span>
          {label}
        </Link>
      ))}
    </div>
  );
}

export type Row = {
  href: string;
  icon: LucideIcon;
  tone?: "sage" | "sand" | "clay";
  title: string;
  sub: string;
  pill?: { text: string; tone: "ok" | "warn" | "bad" };
};
/** Lista agrupada estilo ajustes: filas clicables con icono, texto, pastilla opcional y chevron. */
export function GroupedList({ rows, empty }: { rows: Row[]; empty: ReactNode }) {
  if (!rows.length) return <p className="grouped-empty">{empty}</p>;
  return (
    <ul className="grouped-list">
      {rows.map((row) => {
        const Icon = row.icon;
        return (
          <li key={`${row.href}-${row.title}`}>
            <Link href={row.href} className="grouped-row">
              <span className={`tile-icon tone-${row.tone ?? "sage"}`}>
                <Icon size={18} aria-hidden="true" />
              </span>
              <span className="grouped-text">
                <strong>{row.title}</strong>
                <small>{row.sub}</small>
              </span>
              {row.pill && <span className={`pill pill-${row.pill.tone} pill-plain`}>{row.pill.text}</span>}
              <ChevronRight size={16} className="grouped-chevron" aria-hidden="true" />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
