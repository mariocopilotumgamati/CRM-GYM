"use client";

import "./globals.css";
import { ErrorState } from "@/components/error-state";

// Último recurso si falla el layout raíz: reemplaza todo el documento.
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="es">
      <body>
        <ErrorState reset={reset} digest={error.digest} />
      </body>
    </html>
  );
}
