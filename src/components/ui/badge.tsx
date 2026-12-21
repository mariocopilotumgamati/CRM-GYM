import * as React from "react";
import { cn } from "@/lib/utils";

export type BadgeTone = "neutral" | "success" | "warning" | "danger" | "info";

/** Etiqueta con tonos semánticos (fondo, borde y texto con contraste AA en claro y oscuro). */
export function Badge({ tone = "neutral", className, ...props }: React.ComponentProps<"span"> & { tone?: BadgeTone }) {
  return <span data-slot="badge" data-tone={tone} className={cn("ui-badge", className)} {...props} />;
}
