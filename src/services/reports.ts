import "server-only";
import { reportScope } from "./report-scope";
import { REPORT_PAGE_SIZE } from "@/lib/report-filters";
import { getDb } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import { civilDate, todayGuatemala } from "@/lib/membership-rules";
import { AppError } from "@/lib/errors";
import type { AuthContext } from "@/lib/auth/types";

export function reportRange(from: string, to: string) {
  const first = civilDate.safeParse(from),
    last = civilDate.safeParse(to);
  if (!first.success || !last.success) throw new AppError("DATES", "Usa fechas válidas.", 400);
  const start = new Date(`${from}T00:00:00-06:00`),
    end = new Date(new Date(`${to}T00:00:00-06:00`).getTime() + 86400000);
  if (end <= start || end.getTime() - start.getTime() > 366 * 86400000)
    throw new AppError("DATES", "Selecciona un intervalo de 1 a 366 días.", 400);
  return { gte: start, lt: end };
}
export async function getCommercialReport(ctx: AuthContext, from = todayGuatemala(), to = from, input: unknown = {}) {
  const range = reportRange(from, to);
  const own = ctx.user.role === "STAFF";
  const scope = reportScope(ctx, range, input);
  return getDb().$transaction(
    async (tx) => {
      const [payments, sales, pending, attendance, customers, active, expired, upcoming, pendingSales, compensations] =
        await Promise.all([
          tx.payment.findMany({
            where: scope.confirmedPayment,
            select: {
              id: true,
              membershipId: true,
              amount: true,
              method: true,
              decidedAt: true,
              cashShiftId: true,
              membership: { select: { id: true, basePrice: true, appliedPrice: true } },
              recordedBy: { select: { id: true, name: true } },
            },
          }),
          tx.salePayment.findMany({
            where: scope.confirmedSale,
            select: {
              id: true,
              amount: true,
              method: true,
              createdAt: true,
              decidedAt: true,
              cashShiftId: true,
              sale: {
                select: {
                  actor: { select: { id: true, name: true } },
                  discountAmount: true,
                  items: { select: { productId: true, name: true, quantity: true } },
                },
              },
            },
          }),
          tx.payment.count({ where: { ...scope.payment, status: "PENDING" } }),
          tx.$queryRaw<{ day: string; visits: number; customers: number }[]>(
            Prisma.sql`SELECT to_char("createdAt" AT TIME ZONE 'America/Guatemala', 'YYYY-MM-DD') AS day, count(*)::int AS visits, count(DISTINCT "customerId")::int AS customers FROM "Attendance" WHERE "gymId" = ${ctx.gym.id} AND "createdAt" >= ${range.gte.toISOString()}::timestamptz AND "createdAt" < ${range.lt.toISOString()}::timestamptz ${scope.employee ? Prisma.sql`AND "actorId" = ${scope.employee}` : Prisma.empty} GROUP BY day ORDER BY day`,
          ),
          own ? Promise.resolve(null) : tx.customer.count({ where: { gymId: ctx.gym.id, createdAt: range } }),
          tx.membership.count({
            where: {
              gymId: ctx.gym.id,
              status: "ACTIVE",
              startDate: { lte: new Date(todayGuatemala()) },
              endDate: { gte: new Date(todayGuatemala()) },
            },
          }),
          tx.membership.count({
            where: {
              gymId: ctx.gym.id,
              OR: [{ status: "EXPIRED" }, { status: "ACTIVE", endDate: { lt: new Date(todayGuatemala()) } }],
            },
          }),
          tx.membership.findMany({
            where: {
              gymId: ctx.gym.id,
              status: "ACTIVE",
              startDate: { lte: new Date(todayGuatemala()) },
              endDate: {
                gte: new Date(todayGuatemala()),
                lte: new Date(new Date(todayGuatemala()).getTime() + 7 * 86400000),
              },
            },
            select: { id: true, endDate: true, customer: { select: { id: true, firstName: true, lastName: true } } },
            orderBy: { endDate: "asc" },
            take: 20,
          }),
          tx.salePayment.count({ where: { ...scope.salePayment, status: "PENDING" } }),
          tx.compensation.findMany({
            where: scope.compensation,
            include: {
              payment: { select: { recordedBy: { select: { id: true, name: true } } } },
              salePayment: { select: { sale: { select: { actor: { select: { id: true, name: true } } } } } },
              items: { include: { saleItem: { select: { productId: true, name: true } } } },
            },
          }),
        ]);
      const [attended] = await tx.$queryRaw<{ count: number }[]>(
        Prisma.sql`SELECT count(DISTINCT "customerId")::int AS count FROM "Attendance" WHERE "gymId" = ${ctx.gym.id} AND "createdAt" >= ${range.gte.toISOString()}::timestamptz AND "createdAt" < ${range.lt.toISOString()}::timestamptz ${scope.employee ? Prisma.sql`AND "actorId" = ${scope.employee}` : Prisma.empty}`,
      );
      const rows = [
        ...payments.map((p) => ({
          id: p.id,
          originalId: p.id,
          amount: p.amount,
          method: p.method,
          at: p.decidedAt!,
          employee: p.recordedBy,
          shift: p.cashShiftId,
          source: "Membresía",
        })),
        ...sales.map((p) => ({
          id: p.id,
          originalId: p.id,
          amount: p.amount,
          method: p.method,
          at: p.decidedAt ?? p.createdAt,
          employee: p.sale.actor,
          shift: p.cashShiftId,
          source: "Producto",
        })),
        ...compensations.map((c) => ({
          id: c.id,
          originalId: c.paymentId ?? c.salePaymentId!,
          amount: c.amount.negated(),
          method: c.method,
          at: c.createdAt,
          employee: c.payment?.recordedBy ?? c.salePayment!.sale.actor,
          shift: c.cashShiftId,
          source: `${c.kind === "VOID" ? "Anulaci\u00f3n" : "Devoluci\u00f3n"} ${c.paymentId ? "membres\u00eda" : "producto"}`,
        })),
      ];
      const sum = (method?: string) =>
        rows
          .filter((r) => !method || r.method === method)
          .reduce((s, r) => s.plus(r.amount), new Prisma.Decimal(0))
          .toFixed(2);
      const daily = new Map<string, Prisma.Decimal>();
      const employees = new Map<string, { name: string; amount: Prisma.Decimal; count: number }>();
      const shifts = new Map<string, { id: string; amount: Prisma.Decimal; count: number }>();
      const products = new Map<string, { name: string; quantity: number }>();
      for (const r of rows) {
        const id = r.shift ?? "Sin turno";
        const shift = shifts.get(id) ?? { id, amount: new Prisma.Decimal(0), count: 0 };
        shift.amount = shift.amount.plus(r.amount);
        shift.count++;
        shifts.set(id, shift);
        const day = new Date(r.at.getTime() - 6 * 3600000).toISOString().slice(0, 10);
        daily.set(day, (daily.get(day) ?? new Prisma.Decimal(0)).plus(r.amount));
        const e = employees.get(r.employee.id) ?? { name: r.employee.name, amount: new Prisma.Decimal(0), count: 0 };
        e.amount = e.amount.plus(r.amount);
        e.count++;
        employees.set(r.employee.id, e);
      }
      for (const sale of sales)
        for (const item of sale.sale.items) {
          const p = products.get(item.productId) ?? { name: item.name, quantity: 0 };
          p.quantity += item.quantity;
          products.set(item.productId, p);
        }
      for (const c of compensations)
        for (const item of c.items) {
          const p = products.get(item.saleItem.productId) ?? { name: item.saleItem.name, quantity: 0 };
          p.quantity -= item.quantity;
          products.set(item.saleItem.productId, p);
        }
      const refunds = compensations.reduce((sum, c) => sum.plus(c.amount), new Prisma.Decimal(0));
      const membershipDiscounts = new Map<string, Prisma.Decimal>();
      for (const payment of payments) {
        if (!membershipDiscounts.has(payment.membership.id)) {
          const basePrice = payment.membership.basePrice ?? payment.membership.appliedPrice;
          membershipDiscounts.set(payment.membership.id, basePrice.minus(payment.membership.appliedPrice));
        }
      }
      const discounts = [
        ...membershipDiscounts.values(),
        ...sales.map((payment) => payment.sale.discountAmount),
      ].reduce((total, discount) => total.plus(discount), new Prisma.Decimal(0));
      return {
        attendance,
        attended: attended.count,
        shifts: [...shifts.values()].map((s) => ({ ...s, amount: s.amount.toFixed(2) })),
        rowCount: rows.length,
        page: scope.filters.page,
        gross: new Prisma.Decimal(sum()).plus(refunds).toFixed(2),
        refunds: refunds.toFixed(2),
        discounts: discounts.toFixed(2),
        total: sum(),
        cash: sum("CASH"),
        transfer: sum("TRANSFER"),
        pending: pending + pendingSales,
        visits: attendance.reduce((n, d) => n + d.visits, 0),
        customers,
        active,
        expired,
        upcoming,
        unassigned: rows
          .filter((r) => r.method === "CASH" && !r.shift)
          .reduce((s, r) => s.plus(r.amount), new Prisma.Decimal(0))
          .toFixed(2),
        daily: [...daily]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([day, amount]) => ({ day, amount: amount.toFixed(2) })),
        employees: [...employees.values()].map((e) => ({ ...e, amount: e.amount.toFixed(2) })),
        products: [...products.values()].sort((a, b) => b.quantity - a.quantity).slice(0, 10),
        rows: rows
          .sort((a, b) => b.at.getTime() - a.at.getTime() || a.id.localeCompare(b.id))
          .slice((scope.filters.page - 1) * REPORT_PAGE_SIZE, scope.filters.page * REPORT_PAGE_SIZE)
          .map((r) => ({ ...r, amount: r.amount.toFixed(2) })),
      };
    },
    { isolationLevel: "RepeatableRead" },
  );
}
