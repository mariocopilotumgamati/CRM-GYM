import { ShieldCheck } from "lucide-react";
import { requireSession } from "@/lib/auth/session";
import { AccountSecurityForm } from "@/components/account-security-form";
import { PasskeyControls } from "@/components/passkey-controls";
import { Pill } from "@/components/status-pill";
import { getDb } from "@/lib/db";
import { formatDate } from "@/lib/format";

export default async function Account() {
  const ctx = await requireSession();
  const keys = await getDb().passkey.findMany({
    where: { gymId: ctx.gym.id, userId: ctx.user.id },
    select: { id: true, name: true, createdAt: true },
    orderBy: { createdAt: "desc" },
  });
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Mi cuenta</h1>
          <p>{ctx.user.name}</p>
        </div>
        <Pill tone="info" dot={false}>
          <ShieldCheck size={14} aria-hidden="true" />
          {ctx.user.role === "ADMIN" ? "Administrador" : "Recepción"}
        </Pill>
      </div>
      <div className="account-grid">
        <section className="card account-card">
          <header className="account-card-head">
            <span className="account-card-icon" aria-hidden="true">
              <ShieldCheck size={20} />
            </span>
            <div>
              <h2>Seguridad de mi cuenta</h2>
              <p>Cambia tu contraseña o genera códigos para recuperar el acceso.</p>
            </div>
          </header>
          <AccountSecurityForm />
        </section>
        <PasskeyControls keys={keys.map((k) => ({ id: k.id, name: k.name, added: formatDate(k.createdAt) }))} />
      </div>
    </>
  );
}
