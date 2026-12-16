import { requireMemberPortalSession } from "@/lib/member-portal-session";
import { MemberPortalPasswordForm } from "@/components/member-portal-password-form";

export default async function ChangeMemberPasswordPage() {
  const session = await requireMemberPortalSession({ allowPasswordChange: true });
  return (
    <section className="card record-card portal-auth-card">
      <h1>{session.mustChangePassword ? "Crea tu contraseña" : "Cambiar contraseña"}</h1>
      <p>Usa una contraseña única de al menos 12 caracteres. Al actualizarla, las demás sesiones se cerrarán.</p>
      <MemberPortalPasswordForm />
    </section>
  );
}
