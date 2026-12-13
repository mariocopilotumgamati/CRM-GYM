import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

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
  /** Filas adicionales (desgloses) entre la cifra y el pie. */
  children?: ReactNode;
};

/** Tarjeta de cifra reutilizable: icono con tono, etiqueta, cifra con números tabulares y nota. Solo presenta datos ya calculados. */
export function MetricCard({ icon: Icon, label, value, caption, badge, tone = "info", trend, heading = false, href, onSelect, pressed, className = "", children }: Props) {
  const interactive = !!(href || onSelect);
  const Title = heading && !interactive ? "h2" : "span";
  const classes = `metric-card${trend ? ` metric-${trend}` : ""}${interactive ? " metric-interactive" : ""}${className ? ` ${className}` : ""}`;
  const body = <>
    <span className={`metric-icon tone-${tone}`}><Icon size={18} strokeWidth={1.75} aria-hidden="true" /></span>
    <Title className="metric-title">
      <span className="metric-label">{label}{value !== undefined && <span className="metric-colon">:</span>}</span>
      {value !== undefined && <> <span className="metric-value">{value}</span></>}
    </Title>
    {badge && <span className={`metric-badge tone-${tone}`}>{badge}</span>}
    {children}
    {caption && <span className="metric-caption">{caption}</span>}
  </>;
  if (href) return <Link href={href} className={classes}>{body}</Link>;
  if (onSelect) return <button type="button" className={classes} aria-pressed={pressed} onClick={onSelect}>{body}</button>;
  return <article className={classes}>{body}</article>;
}

/** Fila de desglose dentro de una tarjeta de cifra (icono opcional, texto e importe). */
export function MetricRow({ icon: Icon, label, value }: { icon?: LucideIcon; label: string; value: ReactNode }) {
  return <span className="metric-row"><span>{Icon && <Icon size={15} strokeWidth={1.75} aria-hidden="true" />}{label}</span><strong>{value}</strong></span>;
}
