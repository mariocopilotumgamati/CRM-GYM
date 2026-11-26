export type Role = "ADMIN" | "STAFF";

export type AuthContext = {
  sessionId: string;
  user: { id: string; name: string; email: string; role: Role };
  gym: { id: string; name: string; slug: string };
};

export function hasRole(context: AuthContext, roles: readonly Role[]): boolean {
  return roles.includes(context.user.role);
}

/** Tenant selectors always come from the verified session, never a request parameter. */
export function tenantScope(context: AuthContext): { gymId: string } {
  return { gymId: context.gym.id };
}
