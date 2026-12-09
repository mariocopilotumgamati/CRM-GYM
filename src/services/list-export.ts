import "server-only";
import { z } from "zod";
import { getDb } from "@/lib/db";
import type { AuthContext } from "@/lib/auth/types";
import { AppError } from "@/lib/errors";
import { csvCell } from "@/lib/report-filters";
import { civilDate, effectiveStatus, membershipLabels, todayGuatemala } from "@/lib/membership-rules";

const BATCH = 500;
const line = (cells: string[]) => cells.map(csvCell).join(",") + "\r\n";
const day = (d: Date) => d.toISOString().slice(0, 10);
const gt = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: "America/Guatemala" });
export const EXPORT_KINDS = ["customers", "products", "expenses", "payments"] as const;
const methodLabel = (m: string) => (m === "CASH" ? "Efectivo" : "Transferencia");

/** Exportaciones de listas para ADMIN. Solo lectura, por lotes, sin evidencias ni tokens. */
export async function* listCsv(ctx: AuthContext, kind: string, params: URLSearchParams): AsyncGenerator<string> {
  if (ctx.user.role !== "ADMIN") throw new AppError("FORBIDDEN", "Solo ADMIN puede exportar listas.", 403);
  const type = z.enum(EXPORT_KINDS).parse(kind);
  const db = getDb();
  const today = todayGuatemala();
  const from = civilDate.parse(params.get("from") ?? `${today.slice(0, 7)}-01`), to = civilDate.parse(params.get("to") ?? today);
  const range = { gte: new Date(`${from}T00:00:00-06:00`), lt: new Date(new Date(`${to}T00:00:00-06:00`).getTime() + 86400000) };
  let cursor: string | undefined, total = 0;
  yield "\uFEFF";
  if (type === "customers") yield line(["Código", "Nombre", "Teléfono", "WhatsApp", "Contacto de emergencia", "Teléfono de emergencia", "Estado", "Membresía", "Vence", "Alta"]);
  if (type === "products") yield line(["SKU", "Nombre", "Categoría", "Costo", "Precio", "Stock físico", "Reservado", "Stock mínimo", "Activo"]);
  if (type === "expenses") yield line(["Fecha de pago", "Categoría", "Descripción", "Importe GTQ", "Método", "Estado", "Motivo de anulación"]);
  if (type === "payments") yield line(["Fecha", "Cliente", "Plan", "Método", "Importe GTQ", "Estado"]);
  for (;;) {
    const page = { take: BATCH, orderBy: { id: "asc" as const }, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}) };
    let rows: { id: string; cells: string[] }[] = [];
    if (type === "customers") {
      const found = await db.customer.findMany({ ...page, where: { gymId: ctx.gym.id }, include: { memberships: { where: { status: { not: "CANCELLED" } }, orderBy: { endDate: "desc" }, take: 1, select: { status: true, planName: true, endDate: true } } } });
      rows = found.map(c => { const m = c.memberships[0]; return { id: c.id, cells: [c.code, `${c.firstName} ${c.lastName}`, c.phone, c.whatsapp, c.emergencyContactName, c.emergencyContactPhone, c.isActive ? "Activo" : "Archivado", m ? `${m.planName} (${membershipLabels[effectiveStatus(m.status, m.endDate)]})` : "Sin membresía", m ? day(m.endDate) : "", gt(c.createdAt)] }; });
    } else if (type === "products") {
      const found = await db.product.findMany({ ...page, where: { gymId: ctx.gym.id } });
      rows = found.map(p => ({ id: p.id, cells: [p.sku, p.name, p.category, p.cost.toFixed(2), p.price.toFixed(2), String(p.stock), String(p.reservedStock), String(p.minimumStock), p.isActive ? "Sí" : "No"] }));
    } else if (type === "expenses") {
      const found = await db.expense.findMany({ ...page, where: { gymId: ctx.gym.id, paidAt: range } });
      rows = found.map(e => ({ id: e.id, cells: [gt(e.paidAt), e.category, e.description, e.amount.toFixed(2), methodLabel(e.method), e.voidedAt ? "Anulado" : "Vigente", e.voidReason ?? ""] }));
    } else {
      const found = await db.payment.findMany({ ...page, where: { gymId: ctx.gym.id, createdAt: range }, include: { membership: { select: { planName: true, customer: { select: { firstName: true, lastName: true } } } } } });
      rows = found.map(p => ({ id: p.id, cells: [gt(p.createdAt), `${p.membership.customer.firstName} ${p.membership.customer.lastName}`, p.membership.planName, methodLabel(p.method), p.amount.toFixed(2), ({ CONFIRMED: "Confirmado", PENDING: "Pendiente", REJECTED: "Rechazado" } as Record<string, string>)[p.status] ?? p.status] }));
    }
    for (const row of rows) yield line(row.cells);
    total += rows.length;
    if (rows.length < BATCH) break;
    cursor = rows[rows.length - 1].id;
  }
  await db.auditLog.create({ data: { gymId: ctx.gym.id, actorId: ctx.user.id, action: "LIST_EXPORTED", entity: "Export", entityId: type, metadata: { kind: type, rows: total } } });
}
