import * as React from "react";
import { cn } from "@/lib/utils";

/** Bloque base animado (apagado con `prefers-reduced-motion`). Decorativo: el contenedor anuncia la carga. */
export function Skeleton({ className, ...props }: React.ComponentProps<"i">) {
  return <i aria-hidden="true" className={cn("skeleton", className)} {...props} />;
}

/** Contenedor accesible: anuncia «Cargando» una sola vez y marca la región como ocupada. */
function Busy({
  label = "Cargando…",
  className,
  children,
}: {
  label?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

/** Tarjetas KPI + tarjeta destacada con área de gráfica + lista, igual que Inicio. */
export function DashboardSkeleton() {
  return (
    <Busy className="ui-skeleton-stack" label="Cargando inicio…">
      <Skeleton className="skeleton-title" />
      <Skeleton className="ui-skeleton-hero" />
      <div className="skeleton-kpis">
        {[0, 1, 2].map((item) => (
          <Skeleton key={item} className="skeleton-card" />
        ))}
      </div>
      <TableSkeleton rows={4} bare />
    </Busy>
  );
}

const widths = ["72%", "58%", "84%", "64%", "78%", "52%"];

/** Encabezado + filas con anchos variados. `bare` omite el contenedor de estado (para anidarlo). */
export function TableSkeleton({
  rows = 6,
  columns = 3,
  bare = false,
}: {
  rows?: number;
  columns?: number;
  bare?: boolean;
}) {
  const table = (
    <div className="card skeleton-table">
      <div className="ui-skeleton-head">
        {Array.from({ length: columns }, (_, index) => (
          <Skeleton key={index} />
        ))}
      </div>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="skeleton-row">
          <Skeleton className="skeleton-avatar" />
          <Skeleton className="skeleton-line" style={{ maxWidth: widths[index % widths.length] }} />
          <Skeleton className="skeleton-pill" />
        </div>
      ))}
    </div>
  );
  return bare ? table : <Busy label="Cargando lista…">{table}</Busy>;
}

/** Cuadrícula de tarjetas (POS, productos, planes). */
export function CardGridSkeleton({ items = 8, bare = false }: { items?: number; bare?: boolean }) {
  const grid = (
    <div className="ui-skeleton-grid">
      {Array.from({ length: items }, (_, index) => (
        <Skeleton key={index} className="ui-skeleton-tile" />
      ))}
    </div>
  );
  return bare ? grid : <Busy label="Cargando catálogo…">{grid}</Busy>;
}

/** Ficha con columna principal y lateral (cliente, WhatsApp asistido, paneles). */
export function DetailSkeleton({ bare = false }: { bare?: boolean }) {
  const body = (
    <div className="ui-skeleton-detail">
      <div className="ui-skeleton-stack">
        <Skeleton className="ui-skeleton-hero" />
        <TableSkeleton rows={3} bare />
      </div>
      <div className="ui-skeleton-stack">
        <Skeleton className="ui-skeleton-tile" />
        <Skeleton className="ui-skeleton-tile" />
      </div>
    </div>
  );
  return bare ? body : <Busy label="Cargando ficha…">{body}</Busy>;
}
