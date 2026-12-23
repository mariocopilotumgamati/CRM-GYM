import type { ReactNode } from "react";

/** Tarjeta oscura con la cifra principal de la vista, solo en teléfono (en escritorio la oculta el CSS). Recibe datos ya calculados. */
export function HeroSummary({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <section className="hero-card hero-phone" aria-label={label}>
      <span className="hero-label">{label}</span>
      <strong className="hero-figure">{value}</strong>
      {sub && <span className="hero-sub">{sub}</span>}
    </section>
  );
}
