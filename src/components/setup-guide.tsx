import Link from "next/link";
import { Check, ChevronDown, Circle, Rocket } from "lucide-react";
import { getDb } from "@/lib/db";
import { Pill } from "@/components/status-pill";

/** Guía de primer uso: solo lectura; cada paso se marca solo según lo ya configurado. Se oculta al completarla. */
export async function SetupGuide({ gymId }: { gymId: string }) {
  const db = getDb();
  const [gym, logo, plans, staff, customers] = await Promise.all([
    db.gym.findUniqueOrThrow({ where: { id: gymId }, select: { whatsapp: true } }),
    db.gymLogo.count({ where: { gymId } }),
    db.membershipPlan.count({ where: { gymId, isActive: true } }),
    db.user.count({ where: { gymId, role: "STAFF", isActive: true } }),
    db.customer.count({ where: { gymId } }),
  ]);
  const steps = [
    {
      done: logo > 0,
      label: "Sube el logo y elige el color del gimnasio",
      href: "/configuracion",
      cta: "Ir a Ajustes",
    },
    { done: !!gym.whatsapp, label: "Registra el WhatsApp del gimnasio", href: "/configuracion", cta: "Ir a Ajustes" },
    { done: plans > 0, label: "Crea al menos un plan de membresía", href: "/planes", cta: "Crear plan" },
    { done: staff > 0, label: "Crea una cuenta para recepción", href: "/empleados", cta: "Crear empleado" },
    {
      done: customers > 0,
      label: "Registra o importa tus primeros socios",
      href: "/clientes/importar",
      cta: "Importar socios",
    },
  ];
  const completed = steps.filter((s) => s.done).length;
  if (completed === steps.length) return null;
  return (
    <section className="card setup-guide" aria-label="Guía de primer uso">
      <details open>
        <summary>
          <Rocket size={18} strokeWidth={1.75} aria-hidden="true" />
          <h2>Guía de primer uso</h2>
          <Pill tone="info" dot={false}>
            {completed} de {steps.length}
          </Pill>
          <ChevronDown className="setup-chevron" size={18} aria-hidden="true" />
        </summary>
        <ol>
          {steps.map((s) => (
            <li key={s.label} className={s.done ? "is-done" : undefined}>
              <span className="setup-mark" aria-hidden="true">
                {s.done ? <Check size={14} /> : <Circle size={14} />}
              </span>
              <span>
                {s.label}
                {s.done && <small className="sr-only"> (listo)</small>}
              </span>
              {!s.done && (
                <Link className="record-link" href={s.href}>
                  {s.cta}
                </Link>
              )}
            </li>
          ))}
        </ol>
      </details>
    </section>
  );
}
