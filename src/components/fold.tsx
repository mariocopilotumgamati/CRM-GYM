"use client";
import { useSyncExternalStore } from "react";
import { ChevronDown } from "lucide-react";

const query = "(max-width: 767px)";
function subscribe(callback: () => void) {
  const media = window.matchMedia(query);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

/**
 * Agrupa contenido secundario. En escritorio se muestra tal cual; en el teléfono se convierte en una fila que se
 * despliega (cerrada al inicio), para que la pantalla no sea una columna interminable.
 */
export function Fold({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  const mobile = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
  if (!mobile) return <>{children}</>;
  return (
    <details className="fold">
      <summary>
        <span>
          <strong>{title}</strong>
          {hint && <small>{hint}</small>}
        </span>
        <ChevronDown size={18} aria-hidden="true" />
      </summary>
      <div className="fold-body">{children}</div>
    </details>
  );
}
