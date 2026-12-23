import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { Sparkline } from "@/components/sparkline";
import type { Delta } from "@/lib/trend";

export type MetricTone = "info" | "ok" | "warn" | "bad" | "accent" | "neutral" | "cyan" | "violet";

type Props = {
  icon: LucideIcon;
  label: string;
  /** Cifra principal ya formateada (por ejemplo «Q 12.50» o «8 visitas»). */
  value?: ReactNode;
  /** Texto breve bajo la cifra. */
  caption?: ReactNode;
  /** Etiqueta corta tipo píldora junto a la cifra (por ejemplo «Margen 20%»). */
  badge?: ReactNode;
  tone?: MetricTone;
  /** Resalta ganancia o pérdida (fondo y cifra en verde o rojo). */
  trend?: "gain" | "loss";
  /** Si es true, etiqueta y cifra forman un encabezado («Ingresos netos: Q 12.50») para lectores de pantalla y pruebas. */
  heading?: boolean;
  /** Convierte la tarjeta en enlace. */
  href?: string;
  /** Convierte la tarjeta en botón de selección (por ejemplo, para mostrar un detalle). */
  onSelect?: () => void;
  pressed?: boolean;
  className?: string;
  /** Variación contra el periodo anterior; `good` decide el color (subir gastos es malo). */
  change?: Delta & { good: boolean | null; versus: string };
  /** Serie para la mini gráfica decorativa. */
  spark?: number[];
  /** Filas adicionales (desgloses) entre la cifra y el pie. */
  children?: ReactNode;
};

/** Tarjeta de cifra reutilizable: icono con tono, etiqueta, cifra con números tabulares y nota. Solo presenta datos ya calculados. */
export function MetricCard({
  icon: Icon,
  label,
  value,
  caption,
  badge,
  tone = "info",
  trend,
  heading = false,
  href,
  onSelect,
  pressed,
  className = "",
  change,
  spark,
  children,
}: Props) {
  const Arrow = change?.direction === "up" ? ArrowUpRight : change?.direction === "down" ? ArrowDownRight : Minus;
  const interactive = !!(href || onSelect);
  const Title = heading && !interactive ? "h2" : "span";
  const classes = `metric-card${trend ? ` metric-${trend}` : ""}${interactive ? " metric-interactive" : ""}${className ? ` ${className}` : ""}`;
  const body = (
    <>
      <span className={`metric-icon tone-${tone}`}>
        <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
      </span>
      <Title className="metric-title">
        <span className="metric-label" title={label}>
          {label}
          {value !== undefined && <span className="metric-colon">:</span>}
        </span>
        {value !== undefined && (
          <>
            {" "}
            <span className="metric-value">{value}</span>
          </>
        )}
      </Title>
      {badge && <span className={`metric-badge tone-${tone}`}>{badge}</span>}
      {change && (
        <span className="metric-change">
          <span
            className={`metric-delta ${change.good === null ? "tone-neutral" : change.good ? "tone-ok" : "tone-bad"}`}
          >
            <Arrow size={13} aria-hidden="true" />
            {change.text}
          </span>
          <small>{change.versus}</small>
        </span>
      )}
      {spark && <Sparkline values={spark} />}
      {children}
      {caption && <span className="metric-caption">{caption}</span>}
    </>
  );
  if (href)
    return (
      <Link href={href} className={classes}>
        {body}
      </Link>
    );
  if (onSelect)
    return (
      <button type="button" className={classes} aria-pressed={pressed} onClick={onSelect}>
        {body}
      </button>
    );
  return <article className={classes}>{body}</article>;
}

/** Fila de desglose dentro de una tarjeta de cifra (icono opcional, texto e importe). */
export function MetricRow({ icon: Icon, label, value }: { icon?: LucideIcon; label: string; value: ReactNode }) {
  return (
    <span className="metric-row">
      <span>
        {Icon && <Icon size={15} strokeWidth={1.75} aria-hidden="true" />}
        {label}
      </span>
      <strong>{value}</strong>
    </span>
  );
}
