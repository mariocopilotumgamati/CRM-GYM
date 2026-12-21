import { RecordForm } from "@/components/record-form";
import { BackupStatus } from "@/components/backup-status";
import { getDb } from "@/lib/db";
import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import {
  Banknote,
  BarChart3,
  BellRing,
  Building2,
  Globe2,
  IdCard,
  LockKeyhole,
  MessageCircle,
  ScanLine,
  ShieldCheck,
  ShoppingBag,
  Tags,
  UsersRound,
  Wallet,
  Pencil,
} from "lucide-react";
import { requireSession } from "@/lib/auth/session";
import { getDashboardData } from "@/services/dashboard";
import { formatDate, formatPhone } from "@/lib/format";
import { EditPanel } from "@/components/edit-panel";
import { Fold } from "@/components/fold";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Pill } from "@/components/status-pill";
import { randomUUID } from "node:crypto";
import { getGymBrand } from "@/services/gym-brand";
import { Brand } from "@/components/brand";
import { DataTable } from "@/components/data-table";

export const metadata: Metadata = { title: "Ajustes" };

export default async function SettingsPage() {
  const session = await requireSession();
  if (session.user.role !== "ADMIN") redirect("/dashboard");
  const data = await getDashboardData(session);
  const branding = await getGymBrand(session);

  const contacts = await getDb().gym.findUniqueOrThrow({
    where: { id: session.gym.id },
    select: { whatsapp: true, adminWhatsapp: true, contactVersion: true, licenseUntil: true },
  });
  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow muted-eyebrow">ADMINISTRACIÓN</p>
          <h1>
            Ajustes<span className="heading-dot">.</span>
          </h1>
          <p>La información de tu gimnasio y las cuentas de tu equipo.</p>
        </div>
        <Pill tone="info" dot={false}>
          <ShieldCheck size={14} aria-hidden="true" /> Solo administradores
        </Pill>
      </div>
      <section className="card record-card">
        <h2>Control del negocio</h2>
        <div className="control-grid">
          {[
            ["/notificaciones", "Aprobar transferencias", "Revisa comprobantes pendientes", BellRing],
            ["/pagos", "Cobros de membresías", "Pagos registrados y su estado", Wallet],
            ["/ventas", "Ventas y devoluciones", "Punto de venta e historial", ShoppingBag],
            ["/caja", "Caja y cierres", "Turnos, entradas y salidas", Banknote],
            ["/reportes", "Reportes", "Ingresos, gastos y utilidad", BarChart3],
            ["/planes", "Planes y precios", "Define lo que vendes", Tags],
            ["/membresias", "Membresías", "Historial contratado", IdCard],
            ["/acceso", "Control de entrada", "Escanea QR o tarjeta", ScanLine],
            ["/mensajes", "WhatsApp", "Mensajes preparados", MessageCircle],
          ].map(([href, label, hint, Icon]) => {
            const I = Icon as typeof Wallet;
            return (
              <Link key={href as string} className="control-tile" href={href as string}>
                <span className="control-icon">
                  <I size={18} strokeWidth={1.75} aria-hidden="true" />
                </span>
                <span>
                  <strong>{label as string}</strong>
                  <small>{hint as string}</small>
                </span>
              </Link>
            );
          })}
        </div>
      </section>
      <Fold title="Gimnasio y equipo" hint="Datos, seguridad y cuentas">
        <div className="settings-grid">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Tu gimnasio</CardTitle>
                <CardDescription>Datos del espacio actual</CardDescription>
              </div>
              <Building2 size={22} className="muted-icon" />
            </CardHeader>
            <dl className="settings-details">
              <div>
                <dt>Nombre</dt>
                <dd>{session.gym.name}</dd>
              </div>
              <div>
                <dt>Identificador de acceso</dt>
                <dd className="mono">{session.gym.slug}</dd>
              </div>
              <div>
                <dt>Moneda</dt>
                <dd>
                  Quetzal guatemalteco <Pill dot={false}>GTQ</Pill>
                </dd>
              </div>
              <div>
                <dt>Zona horaria</dt>
                <dd>America/Guatemala</dd>
              </div>
            </dl>
          </Card>
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Acceso protegido</CardTitle>
                <CardDescription>Seguridad del equipo</CardDescription>
              </div>
              <LockKeyhole size={22} className="muted-icon" />
            </CardHeader>
            <div className="security-features">
              <div>
                <ShieldCheck size={20} />
                <span>
                  <strong>Permisos por rol</strong>
                  <small>Administración y recepción con accesos separados.</small>
                </span>
              </div>
              <div>
                <LockKeyhole size={20} />
                <span>
                  <strong>Sesiones individuales</strong>
                  <small>Accesos con vencimiento y cierre de sesión.</small>
                </span>
              </div>
              <div>
                <Globe2 size={20} />
                <span>
                  <strong>Un espacio para cada gimnasio</strong>
                  <small>Los datos pertenecen únicamente a este gimnasio.</small>
                </span>
              </div>
            </div>
          </Card>
        </div>
        <Card className="team-card">
          <CardHeader>
            <div>
              <CardTitle>Equipo del gimnasio</CardTitle>
              <CardDescription>Cuentas registradas y sus permisos actuales</CardDescription>
            </div>
            <Pill dot={false}>
              <UsersRound size={14} aria-hidden="true" /> {data.users.length}{" "}
              {data.users.length === 1 ? "usuario" : "usuarios"}
            </Pill>
          </CardHeader>
          <DataTable label="Equipo del gimnasio" stack>
            <thead>
              <tr>
                <th>USUARIO</th>
                <th>ROL</th>
                <th>ESTADO</th>
                <th>REGISTRO</th>
              </tr>
            </thead>
            <tbody>
              {data.users.map((user) => (
                <tr key={user.id}>
                  <td>
                    <span className="table-user">
                      <span className="team-avatar">{user.name.slice(0, 1).toUpperCase()}</span>
                      <span>
                        <strong>
                          {user.name}
                          {user.id === session.user.id && <small className="you-label">Tú</small>}
                        </strong>
                        <small>{user.email}</small>
                      </span>
                    </span>
                  </td>
                  <td>
                    <Pill tone={user.role === "ADMIN" ? "info" : "neutral"}>
                      {user.role === "ADMIN" ? "Administrador" : "Recepción"}
                    </Pill>
                  </td>
                  <td>
                    <Pill tone={user.isActive ? "ok" : "neutral"}>
                      {user.isActive ? "Habilitado" : "Deshabilitado"}
                    </Pill>
                  </td>
                  <td>{formatDate(user.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </DataTable>
          <div className="table-footer">
            <LockKeyhole size={14} />
            <Link className="record-link" href="/empleados">
              Gestionar empleados y accesos
            </Link>
          </div>
        </Card>
      </Fold>
      <Fold title="Marca y contactos" hint="Logo, color y WhatsApp">
        <section className="card record-card">
          <div className="card-head-row">
            <h2>Marca del gimnasio</h2>
            <EditPanel
              key={`brand-${branding.version}`}
              label="Editar"
              title="Marca del gimnasio"
              description="Nombre, logo privado y color principal. PNG, JPG o WebP, máximo 512 KB."
              icon={<Pencil size={14} aria-hidden="true" />}
            >
              <RecordForm
                operation="gym-brand"
                hidden={{ version: String(branding.version), requestKey: randomUUID() }}
                fields={[
                  { name: "name", label: "Nombre del gimnasio", value: branding.name, required: true, maxLength: 120 },
                  {
                    name: "primaryColor",
                    label: "Color principal",
                    type: "color",
                    value: branding.primaryColor ?? "#365432",
                    required: true,
                  },
                  { name: "removeLogo", label: "Quitar logo actual", type: "checkbox" },
                ]}
              >
                <label className="form-field">
                  <span>Logo del gimnasio</span>
                  <input
                    className="input"
                    type="file"
                    name="logo"
                    data-max-bytes={512 * 1024}
                    accept="image/png,image/jpeg,image/webp"
                  />
                </label>
              </RecordForm>
            </EditPanel>
          </div>
          <Brand branding={branding} />
          <dl className="data-list">
            <div>
              <dt>Nombre</dt>
              <dd>{branding.name}</dd>
            </div>
            <div>
              <dt>Color principal</dt>
              <dd>
                {branding.primaryColor ? (
                  <span className="color-chip">
                    <i style={{ background: branding.primaryColor }} aria-hidden="true" />
                    {branding.primaryColor.toUpperCase()}
                  </span>
                ) : (
                  "Verde por defecto"
                )}
              </dd>
            </div>
          </dl>
        </section>
        <section className="card record-card">
          <div className="card-head-row">
            <h2>Contactos WhatsApp</h2>
            <EditPanel
              key={`contacts-${contacts.contactVersion}`}
              label="Editar"
              title="Contactos de WhatsApp"
              description="Números locales de 8 dígitos usan +502. Para otros países incluye el código internacional. No conecta ni envía mensajes automáticamente."
              icon={<Pencil size={14} aria-hidden="true" />}
            >
              <RecordForm
                operation="contacts"
                hidden={{ version: String(contacts.contactVersion) }}
                fields={[
                  { name: "whatsapp", label: "WhatsApp del gimnasio", value: contacts.whatsapp, maxLength: 20 },
                  {
                    name: "adminWhatsapp",
                    label: "WhatsApp del administrador",
                    value: contacts.adminWhatsapp,
                    maxLength: 20,
                  },
                ]}
              />
            </EditPanel>
          </div>
          <dl className="data-list">
            <div>
              <dt>Del gimnasio</dt>
              <dd>{contacts.whatsapp ? formatPhone(contacts.whatsapp) : "Sin configurar"}</dd>
            </div>
            <div>
              <dt>Del administrador</dt>
              <dd>{contacts.adminWhatsapp ? formatPhone(contacts.adminWhatsapp) : "Sin configurar"}</dd>
            </div>
          </dl>
        </section>
      </Fold>
      <Fold title="Respaldos y licencia" hint="Estado de respaldos y vigencia">
        <BackupStatus />
        <section className="card record-card">
          <div className="card-head-row">
            <h2>Licencia</h2>
            <Pill tone="neutral">{contacts.licenseUntil ? "Con vencimiento" : "Sin vencimiento"}</Pill>
          </div>
          <p className="info-note">
            {contacts.licenseUntil
              ? `Acceso vigente hasta ${formatDate(new Date(contacts.licenseUntil.getTime() - 1))}.`
              : "Instalación existente sin vencimiento configurado."}
          </p>
          <p className="field-hint">
            Renovaciones y suspensión: operador autorizado del sistema; los datos se conservan.
          </p>
        </section>
      </Fold>
    </>
  );
}
