"use client";

import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Error dentro de una tarjeta o sección (no pantalla completa). `onRetry` debe volver a cargar de verdad. */
export function InlineErrorState({
  title = "No pudimos cargar esta información",
  message = "Revisa tu conexión e inténtalo de nuevo. Los datos guardados no se han perdido.",
  onRetry,
}: {
  title?: string;
  message?: string;
  onRetry: () => void;
}) {
  return (
    <div className="card ui-error-state" role="alert">
      <AlertCircle size={32} aria-hidden="true" />
      <h2>{title}</h2>
      <p>{message}</p>
      <Button type="button" variant="outline" onClick={onRetry}>
        Reintentar
      </Button>
    </div>
  );
}

/** Barra fina que indica un refresco silencioso sin ocultar los datos ya visibles. */
export function RefreshingBar({ active }: { active: boolean }) {
  return active ? <div className="ui-refreshing" role="status" aria-label="Actualizando datos" /> : null;
}
