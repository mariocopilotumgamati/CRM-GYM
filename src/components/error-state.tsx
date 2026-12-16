"use client";

import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Mensaje neutro: no culpa a la base de datos ni muestra detalles internos; el código ayuda a soporte. */
export function ErrorState({ reset, digest }: { reset: () => void; digest?: string }) {
  return (
    <div className="full-state" role="alert">
      <AlertCircle size={38} aria-hidden="true" />
      <h1>No pudimos mostrar esta página</h1>
      <p>
        Intenta de nuevo. Si guardabas algo, revisa el registro antes de repetirlo: solo se confirma lo que aparece
        guardado.
      </p>
      {digest && (
        <p className="record-help">
          Código para soporte: <span className="code-chip">{digest}</span>
        </p>
      )}
      <Button onClick={reset}>Volver a intentar</Button>
    </div>
  );
}
