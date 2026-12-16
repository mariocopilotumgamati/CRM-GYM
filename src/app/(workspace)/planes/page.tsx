import { requireRole } from "@/lib/auth/session";
import { CalendarClock } from "lucide-react";
import { getDb } from "@/lib/db";
import { RecordForm } from "@/components/record-form";
import type { Field } from "@/components/record-form";
import { Pill } from "@/components/status-pill";
const fields = (p?: {
  name: string;
  durationDays: number;
  price: { toFixed: (n: number) => string };
  isActive: boolean;
}): Field[] => [
  { name: "name", label: "Nombre del plan", value: p?.name, required: true, maxLength: 80 },
  {
    name: "durationDays",
    label: "Duración en días",
    type: "number",
    value: String(p?.durationDays ?? 30),
    min: "1",
    max: "3660",
    required: true,
  },
  {
    name: "price",
    label: "Precio en quetzales (ej. 150.00)",
    value: p?.price.toFixed(2),
    required: true,
    maxLength: 11,
  },
  { name: "isActive", label: "Disponible para nuevas membresías", type: "checkbox", checked: p?.isActive ?? true },
];
export default async function Plans() {
  const ctx = await requireRole(["ADMIN"]);
  const plans = await getDb().membershipPlan.findMany({ where: { gymId: ctx.gym.id }, orderBy: { createdAt: "asc" } });
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Planes de membresía</h1>
          <p>Define tus precios: diario (1 día), semanal (7), quincenal (15), mensual (30) o personalizado.</p>
        </div>
      </div>
      <div className="card record-card">
        <h2>Nuevo plan</h2>
        <RecordForm operation="plan" fields={fields()} />
      </div>
      {plans.map((p) => (
        <details key={p.id} className="card record-card">
          <summary className="plan-summary">
            <strong>{p.name}</strong>
            <span className="money">Q {p.price.toFixed(2)}</span>
            <Pill tone="neutral" dot={false}>
              <CalendarClock size={12} strokeWidth={1.75} aria-hidden="true" />
              {p.durationDays} días
            </Pill>
            <Pill tone={p.isActive ? "ok" : "neutral"}>{p.isActive ? "Activo" : "Inactivo"}</Pill>
          </summary>
          <p className="record-help">
            Los cambios aplican a nuevas solicitudes. El historial conserva el precio contratado.
          </p>
          <RecordForm operation="plan" hidden={{ id: p.id, version: String(p.version) }} fields={fields(p)} />
        </details>
      ))}
    </>
  );
}
