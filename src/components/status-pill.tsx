import type { ReactNode } from "react";

export type PillTone = "ok" | "warn" | "bad" | "info" | "neutral";

/** Etiqueta única del sistema. Con punto para estados; sin punto (`dot={false}`) para conteos y datos informativos. */
export function Pill({
  tone = "neutral",
  dot = true,
  className = "",
  children,
}: {
  tone?: PillTone;
  dot?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span className={`pill pill-${tone}${dot ? "" : " pill-plain"}${className ? ` ${className}` : ""}`}>
      {children}
    </span>
  );
}

const tones: Record<string, PillTone> = {
  ACTIVE: "ok",
  CONFIRMED: "ok",
  APPROVED: "ok",
  ATTENDED: "ok",
  PAID: "ok",
  PENDING: "warn",
  FROZEN: "info",
  BOOKED: "info",
  PREPARED: "warn",
  REJECTED: "bad",
  CANCELLED: "bad",
  VOIDED: "bad",
  NO_SHOW: "bad",
  EXPIRED: "neutral",
};
/** Estado como píldora con punto; el tono sale de la clave del estado (solo presentación). */
export function StatusPill({ status, label }: { status: string; label: string }) {
  return <Pill tone={tones[status] ?? "neutral"}>{label}</Pill>;
}
