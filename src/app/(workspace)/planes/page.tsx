import { requireRole } from "@/lib/auth/session";
import { CalendarClock, Pencil, Plus } from "lucide-react";
import { getDb } from "@/lib/db";
import { RecordForm } from "@/components/record-form";
import type { Field } from "@/components/record-form";
import { Pill } from "@/components/status-pill";
import { EditPanel } from "@/components/edit-panel";
import { EmptyState } from "@/components/empty-state";
import { formatMoney } from "@/lib/format";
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
          <h1>Planes</h1>
          <p>Lo que vendes y a qué precio. Los cambios aplican a nuevas membresías.</p>
        </div>
      </div>
      <div className="page-actions">
        <EditPanel
          key={`new-${plans.length}-${plans.at(-1)?.version ?? 0}`}
          label="Nuevo plan"
          title="Nuevo plan"
          description="Define nombre, duración y precio. Los precios son en quetzales."
          icon={<Plus size={16} aria-hidden="true" />}
          variant="default"
          size="default"
        >
          <RecordForm operation="plan" fields={fields()} submit="Crear plan" />
        </EditPanel>
      </div>
      {plans.length > 0 && (
        <>
          <dl className="plan-summary">
            <div>
              <dt>Planes</dt>
              <dd>{plans.length}</dd>
            </div>
            <div>
              <dt>Disponibles</dt>
              <dd>{plans.filter((p) => p.isActive).length}</dd>
            </div>
            <div>
              <dt>Desde</dt>
              <dd>
                {formatMoney(
                  plans.filter((p) => p.isActive).reduce((min, p) => (p.price.lt(min) ? p.price : min), plans[0].price),
                )}
              </dd>
            </div>
          </dl>
          <ul className="plan-grid">
            {plans.map((p) => (
              <li key={p.id} className="plan-card" data-inactive={!p.isActive || undefined}>
                <div className="plan-card-top">
                  <span className="plan-duration">
                    <CalendarClock size={14} aria-hidden="true" /> {p.durationDays}{" "}
                    {p.durationDays === 1 ? "día" : "días"}
                  </span>
                  <Pill tone={p.isActive ? "ok" : "neutral"}>{p.isActive ? "Disponible" : "Inactivo"}</Pill>
                </div>
                <h2>{p.name}</h2>
                <p className="plan-price">
                  <small>Q</small>
                  {formatMoney(p.price).slice(2)}
                </p>
                <EditPanel
                  key={`${p.id}-${p.version}`}
                  label="Editar plan"
                  title={`Editar ${p.name}`}
                  description="Los cambios aplican a nuevas solicitudes. El historial conserva el precio contratado."
                  icon={<Pencil size={14} aria-hidden="true" />}
                >
                  <RecordForm
                    operation="plan"
                    hidden={{ id: p.id, version: String(p.version) }}
                    fields={fields(p)}
                    submit="Guardar plan"
                  />
                </EditPanel>
              </li>
            ))}
          </ul>
        </>
      )}
      {!plans.length && (
        <EmptyState
          icon={CalendarClock}
          title="Aún no hay planes"
          hint="Crea tu primer plan con «Nuevo plan» para poder vender membresías."
        />
      )}
    </>
  );
}
