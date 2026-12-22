import { AppError } from "@/lib/errors";

/** Lista de artículos enviada por el formulario: un JSON dañado es un error del formulario (400), no de la conexión. */
export function formItems(value: FormDataEntryValue | undefined, fallback = "[]"): unknown {
  try {
    return JSON.parse(String(value ?? fallback));
  } catch {
    throw new AppError(
      "FORM_ITEMS",
      "La lista de artículos llegó incompleta. Recarga la página e inténtalo de nuevo.",
      400,
    );
  }
}

const EVERYTHING = [
  "/clientes",
  "/planes",
  "/membresias",
  "/dashboard",
  "/inventario",
  "/ventas",
  "/caja",
  "/reportes",
  "/mensajes",
  "/empleados",
  "/configuracion",
  "/notificaciones",
  "/pagos",
  "/acceso",
  "/promociones",
  "/gastos",
  "/cobranza",
];
/**
 * Rutas cuyo contenido cambia con cada operación. Las que mueven dinero, stock o membresías
 * siguen invalidando todo (caja, reportes, Inicio y avisos dependen de ellas).
 */
const AFFECTED: Record<string, string[]> = {
  plan: ["/planes", "/clientes", "/membresias"],
  employee: ["/empleados", "/reportes", "/caja"],
  contacts: ["/configuracion", "/clientes"],
  "public-page": ["/configuracion"],
  message: ["/mensajes", "/clientes", "/notificaciones"],
  "message-status": ["/mensajes", "/clientes", "/notificaciones"],
  "official-message": ["/mensajes"],
  "qr-whatsapp": ["/mensajes", "/clientes"],
  product: ["/inventario", "/ventas", "/dashboard", "/notificaciones"],
  promotion: ["/promociones", "/ventas", "/clientes"],
  "customer-photo": ["/clientes", "/acceso"],
  qr: ["/clientes", "/acceso"],
};

export const affectedRoutes = (operation: string) => AFFECTED[operation] ?? EVERYTHING;
