import type { ReactNode } from "react";
import { ArrowUpDown, ChevronDown } from "lucide-react";

/**
 * Menú «Acciones» de las cabeceras en teléfono: `<details>` nativo, sin JavaScript. Úsalo junto a un
 * `<div className="actions-wide">` con las mismas acciones, que es lo que ve el escritorio.
 * shortcut: no se cierra al tocar fuera (solo al pulsar de nuevo), basta para 2–3 acciones; migrar a popover si crece.
 */
export function ActionMenu({ label = "Acciones", children }: { label?: string; children: ReactNode }) {
  return (
    <details className="action-menu actions-narrow">
      <summary className="button button-outline button-default">
        <ArrowUpDown size={16} strokeWidth={1.75} aria-hidden="true" /> {label}
        <ChevronDown size={16} strokeWidth={1.75} aria-hidden="true" />
      </summary>
      <div className="action-menu-panel">{children}</div>
    </details>
  );
}
