import { requireSession } from "@/lib/auth/session";
import { WorkspaceShell } from "@/components/workspace-shell";
import { getDb } from "@/lib/db";
import { licenseDaysLeft } from "@/lib/license";
import { getGymBrand } from "@/services/gym-brand";

export const dynamic = "force-dynamic";

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  const branding = await getGymBrand(session);
  const license =
    session.user.role === "ADMIN"
      ? await getDb().gym.findUnique({ where: { id: session.gym.id }, select: { licenseUntil: true } })
      : null;
  const daysLeft = licenseDaysLeft(license?.licenseUntil ?? null);
  return (
    <WorkspaceShell user={session.user} gymName={branding.name} branding={branding}>
      {daysLeft !== null && daysLeft <= 15 && (
        <p className="license-warning" role="status">
          La licencia vence en {daysLeft} {daysLeft === 1 ? "día" : "días"}. Renuévala con tu proveedor para no perder
          el acceso.
        </p>
      )}
      {children}
    </WorkspaceShell>
  );
}
