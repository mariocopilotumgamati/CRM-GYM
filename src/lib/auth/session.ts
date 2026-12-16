import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AppError } from "@/lib/errors";
import { hasRole, type AuthContext, type Role } from "@/lib/auth/types";
import { SESSION_COOKIE } from "@/lib/auth/tokens";
import { resolveSessionToken } from "@/lib/auth/resolver";

export type { AuthContext } from "@/lib/auth/types";

export async function getSession(): Promise<AuthContext | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? resolveSessionToken(token) : null;
}

export async function requireSession(): Promise<AuthContext> {
  const context = await getSession();
  if (!context) redirect("/login");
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
