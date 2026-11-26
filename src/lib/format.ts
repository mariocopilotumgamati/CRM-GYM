export const TIME_ZONE = "America/Guatemala";

export function formatDate(date: Date | string, options?: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("es-GT", {
    timeZone: TIME_ZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
    ...options,
  }).format(new Date(date));
}

export function formatTime(date: Date | string) {
  return new Intl.DateTimeFormat("es-GT", {
    timeZone: TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(date));
}

export function activityLabel(action: string) {
  const labels: Record<string, string> = {
    AUTH_LOGIN: "Inicio de sesión",
    AUTH_LOGOUT: "Cierre de sesión",
    USER_SEEDED: "Usuario registrado",
    GYM_SEEDED: "Gimnasio registrado",
    SYSTEM_SEED: "Configuración inicial verificada",
    QR_ISSUE: "QR generado",
    QR_ROTATE: "QR renovado",
    QR_REVOKE: "QR revocado",
    ACCESS_GRANTED: "Ingreso autorizado",
    ACCESS_DENIED: "Ingreso rechazado",
    ACCESS_EXCEPTION: "Ingreso por excepción",
    PAYMENT_CONFIRMED: "Pago confirmado",
    TRANSFER_PENDING: "Transferencia pendiente",
    PAYMENT_REJECTED: "Transferencia rechazada",
    CUSTOMER_CREATED: "Cliente registrado",
    CUSTOMER_UPDATED: "Cliente actualizado",
    CUSTOMER_ARCHIVED: "Cliente archivado",
    PLAN_SAVED: "Plan actualizado",
    MEMBERSHIP_REQUESTED: "Membresía solicitada",
    MEMBERSHIP_CANCELLED: "Solicitud cancelada",
    LOGIN: "Inicio de sesión",
    LOGOUT: "Cierre de sesión",
    LOGIN_SUCCESS: "Inicio de sesión",
    LOGIN_FAILED: "Intento de acceso no válido",
    USER_CREATED: "Usuario registrado",
    GYM_CREATED: "Gimnasio registrado",
    SEED_COMPLETED: "Configuración inicial completada",
    "auth.login": "Inicio de sesión",
    "auth.logout": "Cierre de sesión",
    "user.created": "Usuario registrado",
    "gym.created": "Gimnasio registrado",
  };
  return labels[action] ?? "Actividad de cuenta";
}
