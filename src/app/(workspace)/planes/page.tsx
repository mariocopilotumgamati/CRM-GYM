import { requireRole } from "@/lib/auth/session";
import { CalendarClock, Pencil, Plus } from "lucide-react";
import { getDb } from "@/lib/db";
import { RecordForm } from "@/components/record-form";
import type { Field } from "@/components/record-form";
import { Pill } from "@/components/status-pill";
import { EditPanel } from "@/components/edit-panel";
import { EmptyState } from "@/components/empty-state";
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
      <div className="row-list">
        {plans.map((p) => (
          <div key={p.id} className="row-item">
            <div className="row-item-main">
              <strong>{p.name}</strong>
              <small>
                {p.durationDays} {p.durationDays === 1 ? "día" : "días"}
              </small>
            </div>
            <div className="row-item-meta">
              <span className="money">Q {p.price.toFixed(2)}</span>
              <Pill tone={p.isActive ? "ok" : "neutral"}>{p.isActive ? "Activo" : "Inactivo"}</Pill>
              <EditPanel
                key={`${p.id}-${p.version}`}
                label="Editar"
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
            </div>
          </div>
        ))}
      </div>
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
