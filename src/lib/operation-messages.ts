/** Aviso que se muestra tras guardar cada operación de formulario. Solo se emite cuando el servidor ya persistió. */
const messages: Record<string, string> = {
  customer: "Datos del socio guardados",
  archive: "Socio archivado",
  "customer-photo": "Foto del socio actualizada",
  qr: "Credencial QR actualizada",
  "qr-whatsapp": "QR preparado para WhatsApp",
  plan: "Plan guardado",
  membership: "Solicitud de membresía creada",
  "membership-state": "Estado de la membresía actualizado",
  cancel: "Membresía cancelada",
  enroll: "Socio inscrito",
  promotion: "Promoción guardada",
  product: "Producto guardado",
  stock: "Existencias actualizadas",
  sale: "Venta registrada",
  "sale-decision": "Decisión sobre la venta registrada",
  "cash-open": "Turno abierto",
  "cash-close": "Turno cerrado",
  "cash-movement": "Movimiento de caja registrado",
  "cash-correction": "Corrección del cierre registrada",
  expense: "Gasto guardado",
  "expense-void": "Gasto anulado",
  compensation: "Anulación o devolución registrada",
  "gym-brand": "Marca del gimnasio guardada",
  employee: "Empleado guardado",
  contacts: "Contactos de WhatsApp guardados",
  "public-page": "Página pública guardada",
  message: "Mensaje preparado, aún sin enviar",
  "message-status": "Resultado del mensaje registrado",
  "official-message": "Mensaje encolado, aún sin enviar",
};

export const FLASH_COOKIE = "flash";

export function operationMessage(operation: string) {
  return messages[operation] ?? "Cambios guardados";
}
