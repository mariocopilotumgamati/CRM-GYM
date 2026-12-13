import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export type MetricTone = "info" | "ok" | "warn" | "bad" | "accent" | "neutral";

type Props = {
  icon: LucideIcon;
  label: string;
  /** Cifra principal ya formateada (por ejemplo «Q 12.50» o «8 visitas»). */
  value?: ReactNode;
  /** Texto breve bajo la cifra. */
  caption?: ReactNode;
  tone?: MetricTone;
  /** Resalta ganancia o pérdida (fondo y cifra en verde o rojo). */
  trend?: "gain" | "loss";
  /** Si es true, etiqueta y cifra forman un encabezado («Ingresos netos: Q 12.50») para lectores de pantalla y pruebas. */
  heading?: boolean;
  /** Filas adicionales (desgloses) entre la cifra y el pie. */
  children?: ReactNode;
};

/** Tarjeta de cifra reutilizable: icono con tono, etiqueta, cifra con números tabulares y nota. Solo presenta datos ya calculados. */
export function MetricCard({ icon: Icon, label, value, caption, tone = "info", trend, heading = false, children }: Props) {
  const Title = heading ? "h2" : "p";
  return <article className={`metric-card${trend ? ` metric-${trend}` : ""}`}>
    <span className={`metric-icon tone-${tone}`}><Icon size={18} strokeWidth={1.75} aria-hidden="true" /></span>
    <Title className="metric-title">
      <span className="metric-label">{label}{value !== undefined && <span className="metric-colon">:</span>}</span>
      {value !== undefined && <> <span className="metric-value">{value}</span></>}
    </Title>
    {children}
    {caption && <p className="metric-caption">{caption}</p>}
  </article>;
}

/** Fila de desglose dentro de una tarjeta de cifra (icono opcional, texto e importe). */
export function MetricRow({ icon: Icon, label, value }: { icon?: LucideIcon; label: string; value: ReactNode }) {
  return <p className="metric-row"><span>{Icon && <Icon size={15} strokeWidth={1.75} aria-hidden="true" />}{label}</span><strong>{value}</strong></p>;
}
