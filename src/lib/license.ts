/**
 * Columnas de `Gym` que necesitan sesión, acceso y licencia. Incluir el gimnasio completo trae todas las columnas
 * y basta una columna nueva sin migrar en producción para que nadie pueda iniciar sesión (pasó el 22/12/2026).
 */
export const GYM_ACCESS_SELECT = { id: true, name: true, slug: true, isActive: true, licenseUntil: true } as const;

export function gymAvailable(gym: { isActive: boolean; licenseUntil?: Date | null }, now = new Date()) {
  return gym.isActive && (!gym.licenseUntil || gym.licenseUntil > now);
}

/** Días de acceso que quedan contando hoy; null si la licencia no vence. */
export function licenseDaysLeft(until: Date | null, now = new Date()) {
  return until ? Math.max(0, Math.ceil((until.getTime() - now.getTime()) / 86400000)) : null;
}
