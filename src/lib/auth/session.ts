import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { RETURN_PATH_HEADER, safeReturnPath } from "@/lib/return-path";
import { redirect } from "next/navigation";
import { AppError } from "@/lib/errors";
import { hasRole, type AuthContext, type Role } from "@/lib/auth/types";
import { SESSION_COOKIE } from "@/lib/auth/tokens";
import { resolveSessionToken } from "@/lib/auth/resolver";

export type { AuthContext } from "@/lib/auth/types";

/**
 * La sesión se resuelve una sola vez por solicitud: el layout y la página la piden y antes cada una consultaba la base.
 * `cache` de React vive solo durante esa solicitud, así que un cierre de sesión posterior nunca ve una sesión vieja.
 */
export const getSession = cache(async (): Promise<AuthContext | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? resolveSessionToken(token) : null;
});

export async function requireSession(): Promise<AuthContext> {
  const context = await getSession();
  if (!context) {
    // Sesión vencida: tras iniciar sesión se vuelve a la misma pantalla (solo rutas internas).
    const back = safeReturnPath((await headers()).get(RETURN_PATH_HEADER));
    redirect(back && back !== "/dashboard" ? `/login?volver=${encodeURIComponent(back)}` : "/login");
  }
  return context;
}

export async function requireRole(roles: readonly Role[]): Promise<AuthContext> {
  const context = await requireSession();
  if (!hasRole(context, roles)) redirect("/dashboard");
  return context;
}

export async function requireApiSession(roles?: readonly Role[]): Promise<AuthContext> {
  const context = await getSession();
  if (!context) throw new AppError("UNAUTHENTICATED", "Inicia sesión para continuar.", 401);
  if (roles && !hasRole(context, roles))
    throw new AppError("FORBIDDEN", "No tienes permisos para esta operación.", 403);
  return context;
}
