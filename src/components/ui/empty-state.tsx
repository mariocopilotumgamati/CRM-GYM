import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Vacío con dos significados distintos:
 * - `kind="empty"`: aún no hay registros → mensaje humano y una acción principal para crear el primero (`children`).
 * - `kind="filtered"`: hay registros pero ningún resultado coincide → botón «Limpiar filtros» (`clearHref`).
 */
export function EmptyState({
  kind = "empty",
  icon: Icon,
  title,
  hint,
  clearHref,
  onClear,
  children,
}: {
  kind?: "empty" | "filtered";
  icon: LucideIcon;
  title: string;
  hint?: string;
  clearHref?: string;
  /** Alternativa a `clearHref` en componentes cliente: restablece los filtros sin recargar. */
  onClear?: () => void;
  children?: React.ReactNode;
}) {
  return (
    <div className="card empty-state" data-kind={kind}>
      <span className="empty-icon">
        <Icon size={28} strokeWidth={1.5} aria-hidden="true" />
      </span>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {kind === "filtered" && onClear && (
        <Button type="button" variant="outline" onClick={onClear}>
          Limpiar filtros
        </Button>
      )}
      {kind === "filtered" && clearHref && (
        <Button asChild variant="outline">
          <Link href={clearHref}>Limpiar filtros</Link>
        </Button>
      )}
      {children}
    </div>
  );
}
