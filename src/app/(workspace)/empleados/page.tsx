import { requireRole } from "@/lib/auth/session";
import { Pencil, Search, UserPlus, UsersRound } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { getDb } from "@/lib/db";
import { RecordForm, type Field } from "@/components/record-form";
import { Pill } from "@/components/status-pill";
import { EditPanel } from "@/components/edit-panel";
import { AutoFilterForm } from "@/components/auto-filter-form";
const roles = [
  { value: "STAFF", label: "Recepción (STAFF)" },
  { value: "ADMIN", label: "Administrador (ADMIN)" },
];
const fields = (u?: { name: string; email: string; role: string }): Field[] => [
  { name: "name", label: "Nombre", value: u?.name, required: true, maxLength: 120 },
  { name: "email", label: "Correo electrónico", type: "email", value: u?.email, required: true, maxLength: 254 },
  { name: "role", label: "Rol", value: u?.role ?? "STAFF", options: roles, required: true },
];
const password: Field = {
  name: "password",
  label: "Nueva contraseña (12–128 caracteres)",
  type: "password",
  required: true,
  maxLength: 128,
};
export default async function Employees({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const ctx = await requireRole(["ADMIN"]);
  const { q = "" } = await searchParams;
  const users = await getDb().user.findMany({
    where: {
      gymId: ctx.gym.id,
      OR: [
        { name: { contains: q.slice(0, 120), mode: "insensitive" } },
        { email: { contains: q.slice(0, 120), mode: "insensitive" } },
      ],
    },
    select: { id: true, name: true, email: true, role: true, isActive: true, updatedAt: true },
    orderBy: { name: "asc" },
    take: 100,
  });
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Empleados</h1>
          <p>Cuentas del gimnasio. Al editar o restablecer contraseña se cierran las sesiones de esa cuenta.</p>
        </div>
      </div>
      <div className="page-actions">
        <EditPanel
          key={`new-${users.length}`}
          label="Nuevo empleado"
          title="Nuevo empleado"
          description="Crea la cuenta y acuerda la contraseña de forma privada."
          icon={<UserPlus size={16} aria-hidden="true" />}
          variant="default"
          size="default"
        >
          <RecordForm
            operation="employee"
            hidden={{ mode: "create" }}
            fields={[...fields(), password]}
            submit="Crear empleado"
          />
        </EditPanel>
      </div>
      <AutoFilterForm action="/empleados" className="directory-bar" role="search">
        <div className="directory-search">
          <Search size={16} aria-hidden="true" />
          <input
            className="input"
            name="q"
            defaultValue={q}
            maxLength={120}
            placeholder="Buscar nombre o correo"
            aria-label="Buscar nombre o correo"
          />
        </div>
      </AutoFilterForm>
      <p className="record-help">
        Hasta 100 resultados por búsqueda. Las cuentas se desactivan; su historial se conserva. La recuperación es
        presencial mediante ADMIN, sin envío de contraseñas por correo.
      </p>
      <div className="row-list">
        {users.map((u) => (
          <div key={u.id} className="row-item">
            <div className="row-item-main">
              <span className="person-cell">
                <i className="avatar avatar-0" aria-hidden="true">
                  {u.name.slice(0, 1).toUpperCase()}
                </i>
                <span>
                  <strong>{u.name}</strong>
                  <small className="record-help"> · {u.email}</small>
                </span>
              </span>
            </div>
            <div className="row-item-meta">
              <Pill tone={u.role === "ADMIN" ? "info" : "neutral"}>
                {u.role === "ADMIN" ? "Administrador" : "Recepción"}
              </Pill>
              <Pill tone={u.isActive ? "ok" : "neutral"}>{u.isActive ? "Activo" : "Inactivo"}</Pill>
              <EditPanel
                key={`${u.id}-${u.updatedAt.getTime()}`}
                label="Editar"
                title={`Editar a ${u.name}`}
                description="Al guardar se cierran las sesiones de esta cuenta."
                icon={<Pencil size={14} aria-hidden="true" />}
              >
                <RecordForm
                  operation="employee"
                  hidden={{ mode: "edit", id: u.id, updatedAt: u.updatedAt.toISOString() }}
                  fields={[
                    ...fields(u),
                    { name: "isActive", label: "Cuenta activa", type: "checkbox", checked: u.isActive },
                  ]}
                  submit="Guardar empleado"
                />
                <section>
                  <h3>Restablecer acceso</h3>
                  <p className="record-help">
                    Verifica la identidad del empleado y acuerda una contraseña nueva de forma privada.
                  </p>
                  <RecordForm
                    operation="employee"
                    hidden={{ mode: "password", id: u.id, updatedAt: u.updatedAt.toISOString() }}
                    fields={[password]}
                    submit="Restablecer contraseña"
                  />
                </section>
              </EditPanel>
            </div>
          </div>
        ))}
      </div>
      {!users.length && (
        <EmptyState
          icon={UsersRound}
          title="No hay cuentas para esta búsqueda"
          hint="Cambia el nombre o correo, o crea una cuenta con «Nuevo empleado»."
        />
      )}
    </>
  );
}
