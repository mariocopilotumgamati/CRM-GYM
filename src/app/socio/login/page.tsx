import { redirect } from "next/navigation";
import { getMemberPortalSession } from "@/lib/member-portal-session";
import { MemberPortalLoginForm } from "@/components/member-portal-login-form";

export default async function MemberPortalLoginPage() {
  const session = await getMemberPortalSession();
  if (session) redirect(session.mustChangePassword ? "/socio/cambiar-clave" : "/socio/rutina");
  return (
    <main className="portal-auth-shell">
      <section className="card record-card portal-auth-card">
        <h1>Portal del socio</h1>
        <p>Ingresa con el identificador de tu gimnasio, tu código de socio y tu contraseña.</p>
        <MemberPortalLoginForm />
      </section>
    </main>
  );
}
