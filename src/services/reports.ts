import "server-only";
import { getDb } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import { civilDate, todayGuatemala } from "@/lib/membership-rules";
import { AppError } from "@/lib/errors";
import type { AuthContext } from "@/lib/auth/types";

export function reportRange(from: string, to: string) {
  const first = civilDate.safeParse(from), last = civilDate.safeParse(to);
  if (!first.success || !last.success) throw new AppError("DATES", "Usa fechas válidas.", 400);
  const start = new Date(`${from}T00:00:00-06:00`), end = new Date(new Date(`${to}T00:00:00-06:00`).getTime() + 86400000);
  if (end <= start || end.getTime() - start.getTime() > 366 * 86400000) throw new AppError("DATES", "Selecciona un intervalo de 1 a 366 días.", 400);
  return { gte: start, lt: end };
}
export async function getCommercialReport(ctx: AuthContext, from = todayGuatemala(), to = from) {
  const range = reportRange(from, to);
  const own = ctx.user.role === "STAFF";
  return getDb().$transaction(async tx => {
    const [payments, sales, pending, visits, customers, active, expired, upcoming] = await Promise.all([
      tx.payment.findMany({ where: { gymId: ctx.gym.id, status: "CONFIRMED", decidedAt: range, ...(own ? { recordedById: ctx.user.id } : {}) }, select: { id: true, amount: true, method: true, decidedAt: true, cashShiftId: true, recordedBy: { select: { id: true, name: true } } } }),
      tx.salePayment.findMany({ where: { gymId: ctx.gym.id, status: "CONFIRMED", createdAt: range, ...(own ? { sale: { actorId: ctx.user.id } } : {}) }, select: { id: true, amount: true, method: true, createdAt: true, cashShiftId: true, sale: { select: { actor: { select: { id: true, name: true } }, items: { select: { productId: true, name: true, quantity: true } } } } } }),
      tx.payment.count({ where: { gymId: ctx.gym.id, status: "PENDING", ...(own ? { recordedById: ctx.user.id } : {}) } }),
      tx.attendance.count({ where: { gymId: ctx.gym.id, createdAt: range, ...(own ? { actorId: ctx.user.id } : {}) } }),
      own ? Promise.resolve(null) : tx.customer.count({ where: { gymId: ctx.gym.id, createdAt: range } }),
      tx.membership.count({ where: { gymId: ctx.gym.id, status: "ACTIVE", startDate: { lte: new Date(todayGuatemala()) }, endDate: { gte: new Date(todayGuatemala()) } } }),
      tx.membership.count({ where: { gymId: ctx.gym.id, OR: [{ status: "EXPIRED" }, { status: "ACTIVE", endDate: { lt: new Date(todayGuatemala()) } }] } }),
      tx.membership.findMany({ where: { gymId: ctx.gym.id, status: "ACTIVE", startDate: { lte: new Date(todayGuatemala()) }, endDate: { gte: new Date(todayGuatemala()), lte: new Date(new Date(todayGuatemala()).getTime() + 7 * 86400000) } }, select: { id: true, endDate: true, customer: { select: { id: true, firstName: true, lastName: true } } }, orderBy: { endDate: "asc" }, take: 20 }),
    ]);
    const rows = [...payments.map(p => ({ id: p.id, amount: p.amount, method: p.method, at: p.decidedAt!, employee: p.recordedBy, shift: p.cashShiftId, source: "Membresía" })), ...sales.map(p => ({ id: p.id, amount: p.amount, method: p.method, at: p.createdAt, employee: p.sale.actor, shift: p.cashShiftId, source: "Producto" }))];
    const sum = (method?: string) => rows.filter(r => !method || r.method === method).reduce((s,r) => s.plus(r.amount),new Prisma.Decimal(0)).toFixed(2);
    const daily = new Map<string, Prisma.Decimal>();
    const employees = new Map<string, { name: string; amount: Prisma.Decimal; count: number }>();
    const products = new Map<string, { name: string; quantity: number }>();
    for (const r of rows) {
      const day = new Date(r.at.getTime() - 6 * 3600000).toISOString().slice(0,10);
      daily.set(day,(daily.get(day) ?? new Prisma.Decimal(0)).plus(r.amount));
      const e = employees.get(r.employee.id) ?? { name:r.employee.name,amount:new Prisma.Decimal(0),count:0 };
      e.amount = e.amount.plus(r.amount);e.count++;employees.set(r.employee.id,e);
    }
    for (const sale of sales) for (const item of sale.sale.items) { const p = products.get(item.productId) ?? {name:item.name,quantity:0};p.quantity+=item.quantity;products.set(item.productId,p); }
    return { total:sum(),cash:sum("CASH"),transfer:sum("TRANSFER"),pending,visits,customers,active,expired,upcoming,unassigned:rows.filter(r=>r.method==="CASH"&&!r.shift).reduce((s,r)=>s.plus(r.amount),new Prisma.Decimal(0)).toFixed(2), daily:[...daily].sort(([a],[b])=>a.localeCompare(b)).map(([day,amount])=>({day,amount:amount.toFixed(2)})), employees:[...employees.values()].map(e=>({...e,amount:e.amount.toFixed(2)})), products:[...products.values()].sort((a,b)=>b.quantity-a.quantity).slice(0,10), rows:rows.sort((a,b)=>b.at.getTime()-a.at.getTime()).map(r=>({...r,amount:r.amount.toFixed(2)})) };
  }, { isolationLevel: "RepeatableRead" });
}
