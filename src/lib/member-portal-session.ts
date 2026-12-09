import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { MEMBER_PORTAL_COOKIE } from "@/lib/member-portal-tokens";
import { resolveMemberPortalSession } from "@/services/member-portal";

export async function getMemberPortalSession() {
  const token = (await cookies()).get(MEMBER_PORTAL_COOKIE)?.value;
  return token ? resolveMemberPortalSession(token) : null;
}

export async function requireMemberPortalSession(options: { allowPasswordChange?: boolean } = {}) {
  const context = await getMemberPortalSession();
  if (!context) redirect("/socio/login");
  if (context.mustChangePassword && !options.allowPasswordChange) redirect("/socio/cambiar-clave");
  return context;
}
