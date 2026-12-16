"use client";

import { useEffect, useState } from "react";
import { Timeline } from "@/components/timeline";
import type { TimelineEvent } from "@/lib/timeline";

/** Carga la actividad solo al abrir el resumen; con error permite reintentar. Móntalo con key={id}. */
export function CustomerActivity({ id }: { id: string }) {
  const [state, setState] = useState<{ events?: TimelineEvent[]; failed?: boolean }>({});
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const abort = new AbortController();
    fetch(`/api/customers/${id}/timeline`, { signal: abort.signal, cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error("timeline");
        setState({ events: ((await response.json()) as { events: TimelineEvent[] }).events });
      })
      .catch(() => {
        if (!abort.signal.aborted) setState({ failed: true });
      });
    return () => abort.abort();
  }, [id, attempt]);
  if (state.failed)
    return (
      <p role="alert">
        No pudimos cargar la actividad.{" "}
        <button
          type="button"
          className="record-link"
          onClick={() => {
            setState({});
            setAttempt((value) => value + 1);
          }}
        >
          Reintentar
        </button>
      </p>
    );
  if (!state.events)
    return (
      <div className="skeleton-table" role="status">
        <span className="sr-only">Cargando actividad…</span>
        {[0, 1, 2].map((i) => (
          <i key={i} className="skeleton skeleton-line" />
        ))}
      </div>
    );
  return <Timeline events={state.events} />;
}
