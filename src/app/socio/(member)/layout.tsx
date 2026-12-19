import Link from "next/link";
import { requireMemberPortalSession } from "@/lib/member-portal-session";
import { memberLogoutAction } from "@/app/socio/actions";

export default async function MemberPortalLayout({ children }: { children: React.ReactNode }) {
  const session = await requireMemberPortalSession({ allowPasswordChange: true });
  return (
    <main className="member-portal">
      <header className="member-portal-header">
        <div>
          <strong>{session.gym.name}</strong>
          <span>Portal del socio</span>
        </div>
        <div>
          <span>
            {session.customer.firstName} {session.customer.lastName}
          </span>
          <form action={memberLogoutAction}>
            <button className="record-link" type="submit">
              Cerrar sesión
            </button>
          </form>
        </div>
      </header>
      {!session.mustChangePassword && (
        <nav className="member-portal-nav" aria-label="Portal del socio">
          <Link className="record-link" href="/socio/rutina">
            Mi rutina
          </Link>
          <Link className="record-link" href="/socio/clases">
            Clases y reservas
          </Link>
          <Link className="record-link" href="/socio/cambiar-clave">
            Cambiar contraseña
          </Link>
        </nav>
      )}
      {session.mustChangePassword && (
        <p className="record-help">Por seguridad, cambia tu contraseña temporal para continuar.</p>
      )}
      {children}
    </main>
  );
}
