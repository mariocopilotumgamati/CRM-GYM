export function gymAvailable(gym: { isActive: boolean; licenseUntil?: Date | null }, now = new Date()) {
  return gym.isActive && (!gym.licenseUntil || gym.licenseUntil > now);
}

/** Días de acceso que quedan contando hoy; null si la licencia no vence. */
export function licenseDaysLeft(until: Date | null, now = new Date()) {
  return until ? Math.max(0, Math.ceil((until.getTime() - now.getTime()) / 86400000)) : null;
}
