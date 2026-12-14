"use client";

import { ErrorState } from "@/components/error-state";

// Dentro del área de trabajo: el menú y la cabecera siguen visibles.
export default function WorkspaceError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorState reset={reset} digest={error.digest} />;
}
