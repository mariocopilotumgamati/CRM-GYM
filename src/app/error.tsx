"use client";

import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <div className="full-state"><AlertCircle size={38} /><h1>No pudimos cargar esta página</h1><p>Comprueba que PostgreSQL esté disponible e inténtalo de nuevo. No se ha confirmado ninguna operación.</p><Button onClick={reset}>Volver a intentar</Button></div>;
}
