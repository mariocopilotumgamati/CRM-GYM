import { z } from "zod";

export const civilDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0,10) === value;
}, "Fecha inválida");
export function todayGuatemala() {
  return new Date(Date.now() - 6 * 3600000).toISOString().slice(0,10);
}
/** Inclusive final day; daily plans allow access throughout the selected local day. */
export function membershipEnd(start: string, durationDays: number) {
  const parsed = civilDate.parse(start);
  if (!Number.isInteger(durationDays) || durationDays < 1 || durationDays > 3660) throw new Error("Duración inválida");
  return new Date(new Date(`${parsed}T00:00:00Z`).getTime() + (durationDays - 1) * 86400000);
}
export function effectiveStatus(status: string, end: Date, today = todayGuatemala()) {
  return status === "ACTIVE" && end.toISOString().slice(0,10) < today ? "EXPIRED" : status;
}
export const membershipLabels: Record<string,string> = { PENDING:"Pendiente de pago", ACTIVE:"Activa", EXPIRED:"Vencida", FROZEN:"Congelada", CANCELLED:"Cancelada" };
export const customerSchema = z.object({
  id:z.string().optional(), version:z.coerce.number().int().min(1).default(1),
  firstName:z.string().trim().min(1).max(80), middleName:z.string().trim().max(80),
  lastName:z.string().trim().min(1).max(80), secondLastName:z.string().trim().max(80),
  phone:z.string().trim().transform(v=>v.replace(/[\s()-]/g,"")).pipe(z.string().regex(/^\+?\d{8,15}$/)),
  whatsapp:z.string().trim().transform(v=>v.replace(/[\s()-]/g,"")).pipe(z.string().regex(/^(\+?\d{8,15})?$/)),
  birthDate:z.union([civilDate.refine(v=>v<=todayGuatemala() && v>="1900-01-01"),z.literal("")]),
  notes:z.string().trim().max(2000),
  // Opcionales: si el formulario no los envía (undefined) la actualización no los toca.
  emergencyContactName:z.string().trim().max(120).optional(),
  emergencyContactPhone:z.string().trim().transform(v=>v.replace(/[\s()-]/g,"")).pipe(z.string().regex(/^(\+?\d{8,15})?$/)).optional(),
  communicationConsent:z.boolean(), allowDuplicate:z.boolean(),
});
export const planSchema = z.object({
  id:z.string().optional(), version:z.coerce.number().int().min(1).default(1),
  name:z.string().trim().min(1).max(80), durationDays:z.coerce.number().int().min(1).max(3660),
  price:z.string().regex(/^\d{1,8}(\.\d{1,2})?$/, "Precio inválido; usa hasta dos decimales"), isActive:z.boolean(),
});
