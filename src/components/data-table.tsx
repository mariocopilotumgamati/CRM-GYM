import type { ReactNode } from "react";

type Props = {
  /** Nombre accesible del área desplazable (lectores de pantalla y teclado). */
  label: string;
  /** Envuelve la tabla en una tarjeta. */
  card?: boolean;
  /** En celular, cada fila se muestra como tarjeta en vez de desplazarse de lado. */
  stack?: boolean;
  /** Filas más compactas (tablas secundarias dentro de un detalle). */
  compact?: boolean;
  hidden?: boolean;
  className?: string;
  children: ReactNode;
};

/** Tabla única del sistema: contenedor desplazable con nombre, indicador de desplazamiento y estilos comunes. */
export function DataTable({
  label,
  card = false,
  stack = false,
  compact = false,
  hidden,
  className = "",
  children,
}: Props) {
  return (
    <div
      className={`table-scroll${card ? " card" : ""}${className ? ` ${className}` : ""}`}
      role="region"
      aria-label={label}
      tabIndex={0}
      hidden={hidden}
    >
      <table className={`data-table${stack ? " stack-table" : ""}${compact ? " report-compact-table" : ""}`}>
        {children}
      </table>
    </div>
  );
}
