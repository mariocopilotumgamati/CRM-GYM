import { legacyModulesEnabled } from "@/lib/features";
import { ShieldCheck } from "lucide-react";
import { requireSession } from "@/lib/auth/session";
import { AccountSecurityForm } from "@/components/account-security-form";
import { PasskeyControls } from "@/components/passkey-controls";
import { getDb } from "@/lib/db";
export default async function Account() {
  const ctx = await requireSession();
  const keys = await getDb().passkey.findMany({
    where: { gymId: ctx.gym.id, userId: ctx.user.id },
    select: { id: true, name: true },
    orderBy: { createdAt: "desc" },
  });
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Mi cuenta</h1>
          <p>
            {ctx.user.name} · {ctx.user.role === "ADMIN" ? "Administrador" : "Recepción"}
          </p>
        </div>
      </div>
      <section className="card record-card">
        <h2>
          <ShieldCheck size={18} strokeWidth={1.75} aria-hidden="true" /> Seguridad de mi cuenta
        </h2>
        <p>
          Cambiar contraseña cierra todas tus sesiones y revoca códigos anteriores. Genera y guarda códigos para
          recuperar tu acceso sin administrador ni correo externo.
        </p>
        <AccountSecurityForm />
        {legacyModulesEnabled() && <PasskeyControls register keys={keys} />}
      </section>
    </>
  );
}
