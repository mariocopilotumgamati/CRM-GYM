import { cookies } from "next/headers";
import { ImageInputEnhancer } from "@/components/image-input-enhancer";
import { ChipRailEnhancer } from "@/components/chip-rail-enhancer";
import { FlashToast } from "@/components/flash-toast";
import { FLASH_COOKIE } from "@/lib/operation-messages";
import { requireSession } from "@/lib/auth/session";
import { WorkspaceShell } from "@/components/workspace-shell";
import { getDb } from "@/lib/db";
import { licenseDaysLeft } from "@/lib/license";
import { getGymBrand } from "@/services/gym-brand";

function safeDecode(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return undefined;
  }
}

export const dynamic = "force-dynamic";

export default async function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  // Marca y licencia no dependen una de otra: se piden a la vez.
  const [branding, license] = await Promise.all([
    getGymBrand(session),
    session.user.role === "ADMIN"
      ? getDb().gym.findUnique({ where: { id: session.gym.id }, select: { licenseUntil: true } })
      : null,
  ]);
  const flash = (await cookies()).get(FLASH_COOKIE)?.value;
  const daysLeft = licenseDaysLeft(license?.licenseUntil ?? null);
  return (
    <WorkspaceShell user={session.user} gymName={branding.name} branding={branding}>
      {daysLeft !== null && daysLeft <= 15 && (
        <p className="license-warning" role="status">
          La licencia vence en {daysLeft} {daysLeft === 1 ? "día" : "días"}. Renuévala con tu proveedor para no perder
          el acceso.
        </p>
      )}
      <ImageInputEnhancer />
      <ChipRailEnhancer />
      <FlashToast value={flash ? safeDecode(flash) : undefined} />
      {children}
    </WorkspaceShell>
  );
}
