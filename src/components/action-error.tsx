"use client";

import { RefreshCw } from "lucide-react";

type State = { error?: string; code?: string };

/**
 * Error de una acción de servidor. Un conflicto de versión (otro guardado cambió el registro) se explica
 * con una salida clara; cualquier otro error se muestra como texto de alerta.
 */
export function ActionError({
  state,
  title = "Este registro cambió mientras lo llenabas.",
  hint = "Otro guardado reciente actualizó el registro, por eso no se aplicó tu cambio. Recarga la página para ver la versión actual y vuelve a hacerlo.",
  children,
}: {
  state: State;
  title?: string;
  hint?: string;
  children?: React.ReactNode;
}) {
  if (!state.error) return null;
  if (state.code !== "CONFLICT")
    return (
      <p role="alert" className="form-error">
        {state.error}
      </p>
    );
  return (
    <div role="alert" className="form-error conflict-notice">
      <strong>{title}</strong>
      <p>{hint}</p>
      {children}
      <button type="button" className="button button-outline button-default" onClick={() => window.location.reload()}>
        <RefreshCw size={14} strokeWidth={1.75} aria-hidden="true" /> Recargar la página
      </button>
    </div>
  );
}
