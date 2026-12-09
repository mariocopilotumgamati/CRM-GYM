const tones: Record<string, "ok" | "warn" | "bad" | "info" | "neutral"> = {
  ACTIVE: "ok", CONFIRMED: "ok", APPROVED: "ok", ATTENDED: "ok", PAID: "ok",
  PENDING: "warn", FROZEN: "info", BOOKED: "info", PREPARED: "warn",
  REJECTED: "bad", CANCELLED: "bad", VOIDED: "bad", NO_SHOW: "bad", EXPIRED: "neutral",
};
/** Estado como píldora con punto; el tono sale de la clave del estado (solo presentación). */
export function StatusPill({ status, label }: { status: string; label: string }) {
  return <span className={`pill pill-${tones[status] ?? "neutral"}`}>{label}</span>;
}
