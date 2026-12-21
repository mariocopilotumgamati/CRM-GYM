"use client";

import * as React from "react";
import { InlineErrorState } from "@/components/ui/error-state";

/**
 * Evita pantallas en blanco ante un fallo de render dentro de una sección. «Reintentar» limpia el error y vuelve a
 * montar los hijos. No registra el error ni muestra detalles internos. Las rutas ya tienen `error.tsx` propio.
 */
export class ErrorBoundary extends React.Component<{ children: React.ReactNode; title?: string }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return <InlineErrorState title={this.props.title} onRetry={() => this.setState({ failed: false })} />;
  }
}
