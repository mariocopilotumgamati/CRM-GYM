"use client";
import { useId, useState, type KeyboardEvent, type ReactNode } from "react";
import { ErrorBoundary } from "@/components/ui/error-boundary";

export type HomeTab = { id: string; label: string; badge?: number; content: ReactNode };

/**
 * Secciones de Inicio. En el teléfono se muestra una sola a la vez, con la barra de pestañas fija arriba, para que
 * todo quede a un toque sin desplegar nada ni recorrer una columna interminable. En escritorio la barra se oculta y
 * todas las secciones se ven una debajo de otra, como siempre.
 */
export function HomeTabs({ tabs }: { tabs: HomeTab[] }) {
  const base = useId();
  const [active, setActive] = useState(tabs[0].id);
  const move = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const target = tabs[(next + tabs.length) % tabs.length];
    setActive(target.id);
    document.getElementById(`${base}-tab-${target.id}`)?.focus();
  };
  return (
    <div className="home-tabs-root">
      <div className="home-tabs" role="tablist" aria-label="Secciones de Inicio">
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            id={`${base}-tab-${tab.id}`}
            type="button"
            role="tab"
            aria-selected={active === tab.id}
            aria-controls={`${base}-panel-${tab.id}`}
            tabIndex={active === tab.id ? 0 : -1}
            className="home-tab"
            onClick={() => setActive(tab.id)}
            onKeyDown={(event) => move(event, index)}
          >
            {tab.label}
            {tab.badge ? <span className="home-tab-badge">{tab.badge > 99 ? "99+" : tab.badge}</span> : null}
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          id={`${base}-panel-${tab.id}`}
          role="tabpanel"
          aria-labelledby={`${base}-tab-${tab.id}`}
          className="home-tabpanel"
          data-active={active === tab.id}
        >
          <ErrorBoundary title={`No pudimos mostrar ${tab.label}`}>{tab.content}</ErrorBoundary>
        </div>
      ))}
    </div>
  );
}
