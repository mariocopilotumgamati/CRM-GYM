"use client";
import { useEffect, useRef, useSyncExternalStore } from "react";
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
 * Si la dirección apunta a algo de su interior (p. ej. #whatsapp), se abre sola y lo muestra.
 */
export function Fold({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  const mobile = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
  const details = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (!mobile) return;
    const reveal = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      const target = id ? details.current?.querySelector(`[id="${CSS.escape(id)}"]`) : null;
      if (!target || !details.current) return;
      details.current.open = true;
      target.scrollIntoView({ block: "center" });
    };
    reveal();
    window.addEventListener("hashchange", reveal);
    return () => window.removeEventListener("hashchange", reveal);
  }, [mobile]);
  if (!mobile) return <>{children}</>;
  return (
    <details className="fold" ref={details}>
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
