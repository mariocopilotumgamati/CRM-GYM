import { RecordForm } from "@/components/record-form";
import { BackupStatus } from "@/components/backup-status";
import { getDb } from "@/lib/db";
import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ChevronRight, LockKeyhole, Pencil, ShieldCheck, UsersRound } from "lucide-react";
import { requireSession } from "@/lib/auth/session";
import { formatDate, formatPhone } from "@/lib/format";
import { EditPanel } from "@/components/edit-panel";
import { Pill } from "@/components/status-pill";
import { randomUUID } from "node:crypto";
import { getGymBrand } from "@/services/gym-brand";
import { getPublicPageSettings } from "@/services/public-page";
import { Brand } from "@/components/brand";

export const metadata: Metadata = { title: "Ajustes" };

export default async function SettingsPage() {
  const session = await requireSession();
  if (session.user.role !== "ADMIN") redirect("/dashboard");
  const branding = await getGymBrand(session);
  const userCount = await getDb().user.count({ where: { gymId: session.gym.id, isActive: true } });

  const contacts = await getDb().gym.findUniqueOrThrow({
    where: { id: session.gym.id },
    select: { whatsapp: true, adminWhatsapp: true, contactVersion: true, licenseUntil: true },
  });
  const publicPage = await getPublicPageSettings(session);
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>
            Ajustes<span className="heading-dot">.</span>
          </h1>
          <p>La información de tu gimnasio y las cuentas de tu equipo.</p>
        </div>
        <Pill tone="info" dot={false}>
          <ShieldCheck size={14} aria-hidden="true" /> Solo administradores
        </Pill>
      </div>
      <div className="settings-layout">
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
            <div>
              <dt>Identificador de acceso</dt>
              <dd className="mono">{session.gym.slug}</dd>
            </div>
            <div>
              <dt>Moneda y zona horaria</dt>
              <dd>
                <Pill dot={false}>GTQ</Pill> America/Guatemala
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
        <section className="card record-card">
          <div className="card-head-row">
            <h2>Página pública</h2>
            <EditPanel
              key={`public-${publicPage.publicVersion}`}
              label="Editar"
              title="Página pública del gimnasio"
              description="Una página sin inicio de sesión con tu descripción, dirección, horario, planes activos con su precio real y tu WhatsApp. Está apagada hasta que la actives. Nunca muestra socios, pagos ni empleados."
              icon={<Pencil size={14} aria-hidden="true" />}
            >
              <RecordForm
                operation="public-page"
                hidden={{ version: String(publicPage.publicVersion) }}
                fields={[
                  {
                    name: "publicPageEnabled",
                    label: "Publicar la página",
                    type: "checkbox",
                    checked: publicPage.publicPageEnabled,
                  },
                  {
                    name: "publicDescription",
                    label: "Descripción corta",
                    type: "textarea",
                    value: publicPage.publicDescription,
                    maxLength: 500,
                  },
                  { name: "publicAddress", label: "Dirección", value: publicPage.publicAddress, maxLength: 200 },
                  {
                    name: "publicMapUrl",
                    label: "Enlace del mapa (https://…)",
                    type: "url",
                    value: publicPage.publicMapUrl,
                    maxLength: 300,
                  },
                  {
                    name: "publicHours",
                    label: "Horario (una línea por día o grupo de días)",
                    type: "textarea",
                    value: publicPage.publicHours,
                    maxLength: 400,
                  },
                ]}
              />
            </EditPanel>
          </div>
          <dl className="data-list">
            <div>
              <dt>Estado</dt>
              <dd>
                <Pill tone={publicPage.publicPageEnabled ? "ok" : "neutral"}>
                  {publicPage.publicPageEnabled ? "Publicada" : "Apagada"}
                </Pill>
              </dd>
            </div>
            <div>
              <dt>Dirección web</dt>
              <dd>
                {publicPage.publicPageEnabled ? (
                  <Link href={`/g/${session.gym.slug}`} className="record-link">
                    /g/{session.gym.slug}
                  </Link>
                ) : (
                  "Se activa al publicarla"
                )}
              </dd>
            </div>
          </dl>
        </section>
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
        <BackupStatus />
        <section className="card record-card settings-links">
          <h2>Equipo y cuenta</h2>
          <ul className="grouped-list">
            <li>
              <Link className="grouped-row" href="/empleados">
                <span className="control-icon">
                  <UsersRound size={18} strokeWidth={1.75} aria-hidden="true" />
                </span>
                <span className="grouped-text">
                  <strong>Empleados y accesos</strong>
                  <small>
                    {userCount} {userCount === 1 ? "usuario" : "usuarios"} con acceso al gimnasio
                  </small>
                </span>
                <ChevronRight size={18} className="grouped-chevron" aria-hidden="true" />
              </Link>
            </li>
            <li>
              <Link className="grouped-row" href="/cuenta">
                <span className="control-icon">
                  <LockKeyhole size={18} strokeWidth={1.75} aria-hidden="true" />
                </span>
                <span className="grouped-text">
                  <strong>Mi cuenta y seguridad</strong>
                  <small>Contraseña, rostro o huella y dispositivos</small>
                </span>
                <ChevronRight size={18} className="grouped-chevron" aria-hidden="true" />
              </Link>
            </li>
          </ul>
        </section>
      </div>
    </>
  );
}
