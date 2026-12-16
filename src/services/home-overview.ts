import "server-only";
import { Prisma } from "@/generated/prisma/client";
import type { AuthContext } from "@/lib/auth/types";
import { getDb } from "@/lib/db";
import { todayGuatemala } from "@/lib/membership-rules";
import { monthDays, previousPeriod, resolveMonth, type HomeOverview, type Person } from "@/lib/home-month";
import { reportMovements, reportRange } from "./reports";
import { reportScope } from "./report-scope";
import { assertAdmin } from "@/lib/auth/roles";

const localDay = (instant: Date) => new Date(instant.getTime() - 6 * 3600000).toISOString().slice(0, 10);
const civilDay = (date: Date) => date.toISOString().slice(0, 10);
// Solo presentación: "2026-12-13" → "13 dic 2026" para las notas de las listas.
const shortDay = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("es-GT", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
const customerSelect = { select: { id: true, firstName: true, lastName: true } } as const;
const person = (c: { id: string; firstName: string; lastName: string }, note: string): Person => ({
  id: c.id,
  name: `${c.firstName} ${c.lastName}`,
  note,
});

/** Resumen del mes para ADMIN. Mismas reglas de cobro que reportes: confirmados menos reintegros. */
export async function getHomeOverview(ctx: AuthContext, requestedMonth?: string): Promise<HomeOverview> {
  assertAdmin(ctx, "Solo ADMIN puede consultar el resumen del negocio.");
  const today = todayGuatemala();
  const month = resolveMonth(requestedMonth, today);
  const dates = monthDays(month);
  const range = reportRange(dates[0], dates[dates.length - 1]);
  const gymId = ctx.gym.id;
  const instants = (column: Prisma.Sql) =>
    Prisma.sql`${column} >= ${range.gte.toISOString()}::timestamptz AND ${column} < ${range.lt.toISOString()}::timestamptz`;
  const asDate = (day: string) => new Date(`${day}T00:00:00Z`);
  const before = previousPeriod(month, today);
  const beforeRange = reportRange(before.from, before.to);
  const beforeScope = reportScope(ctx, beforeRange);
  const [
    incomeByDay,
    expensesByDay,
    customers,
    endings,
    visits,
    current,
    oldPayments,
    oldSales,
    oldRefunds,
    oldExpenses,
    oldCustomers,
  ] = await getDb().$transaction(
    async (tx) =>
      Promise.all([
        // Ingresos netos y gastos sumados por día de Guatemala en SQL, con los mismos movimientos que Reportes.
        tx.$queryRaw<{ day: string; amount: Prisma.Decimal }[]>(
          Prisma.sql`WITH m AS (${reportMovements(gymId, range, "", "", "")}) SELECT to_char(at AT TIME ZONE 'America/Guatemala', 'YYYY-MM-DD') AS day, sum(amount) AS amount FROM m GROUP BY 1`,
        ),
        tx.$queryRaw<{ day: string; category: string; amount: Prisma.Decimal }[]>(
          Prisma.sql`SELECT to_char("paidAt" AT TIME ZONE 'America/Guatemala', 'YYYY-MM-DD') AS day, category, sum(amount) AS amount FROM "Expense" WHERE "gymId" = ${gymId} AND ${instants(Prisma.sql`"paidAt"`)} AND "voidedAt" IS NULL GROUP BY 1, 2`,
        ),
        tx.customer.findMany({
          where: { gymId, createdAt: range },
          select: { id: true, firstName: true, lastName: true, createdAt: true },
          orderBy: { createdAt: "desc" },
        }),
        tx.membership.findMany({
          where: {
            gymId,
            status: { in: ["ACTIVE", "EXPIRED"] },
            endDate: { gte: asDate(dates[0]), lte: asDate(dates[dates.length - 1]) },
          },
          select: { endDate: true, planName: true, customer: customerSelect },
          orderBy: { endDate: "asc" },
        }),
        // Visitas: la tabla más grande del mes; se cuentan por día de Guatemala en SQL en vez de traer cada fila.
        tx.$queryRaw<{ day: string; visits: number }[]>(
          Prisma.sql`SELECT to_char("createdAt" AT TIME ZONE 'America/Guatemala', 'YYYY-MM-DD') AS day, count(*)::int AS visits FROM "Attendance" WHERE "gymId" = ${gymId} AND "createdAt" >= ${range.gte.toISOString()}::timestamptz AND "createdAt" < ${range.lt.toISOString()}::timestamptz GROUP BY day`,
        ),
        tx.membership.findMany({
          where: { gymId, status: "ACTIVE", endDate: { gte: asDate(today) }, customer: { isActive: true } },
          select: { startDate: true, endDate: true, planName: true, customer: customerSelect },
          orderBy: { endDate: "asc" },
        }),
        tx.payment.aggregate({ where: beforeScope.confirmedPayment, _sum: { amount: true } }),
        tx.salePayment.aggregate({ where: beforeScope.confirmedSale, _sum: { amount: true } }),
        tx.compensation.aggregate({ where: beforeScope.compensation, _sum: { amount: true } }),
        tx.expense.aggregate({ where: { gymId, paidAt: beforeRange, voidedAt: null }, _sum: { amount: true } }),
        tx.customer.count({ where: { gymId, createdAt: beforeRange } }),
      ]),
    { isolationLevel: "RepeatableRead" },
  );

  const zero = () => new Prisma.Decimal(0);
  const days = new Map(
    dates.map((date) => [
      date,
      { date, income: zero(), expenses: zero(), visits: 0, newCustomers: [] as Person[], expirations: [] as Person[] },
    ]),
  );
  const categories = new Map<string, Prisma.Decimal>();
  for (const income of incomeByDay) {
    const day = days.get(income.day);
    if (day) day.income = day.income.plus(income.amount);
  }
  for (const e of expensesByDay) {
    const day = days.get(e.day);
    if (day) day.expenses = day.expenses.plus(e.amount);
    categories.set(e.category, (categories.get(e.category) ?? zero()).plus(e.amount));
  }
  for (const c of customers) days.get(localDay(c.createdAt))?.newCustomers.push(person(c, "Nuevo cliente"));
  for (const m of endings) days.get(civilDay(m.endDate))?.expirations.push(person(m.customer, `Vence ${m.planName}`));
  for (const v of visits) {
    const day = days.get(v.day);
    if (day) day.visits += v.visits;
  }

  // Un socio cuenta una vez; una renovación ya pagada evita que figure por vencer.
  const members = new Map<string, { active: boolean; last: (typeof current)[number] }>();
  for (const m of current) {
    const previous = members.get(m.customer.id);
    members.set(m.customer.id, { active: (previous?.active ?? false) || civilDay(m.startDate) <= today, last: m });
  }
  const soon = civilDay(new Date(asDate(today).getTime() + 7 * 86400000));
  const active = [...members.values()].filter((m) => m.active);
  const total = (key: "income" | "expenses") => [...days.values()].reduce((sum, d) => sum.plus(d[key]), zero());
  const income = total("income"),
    spent = total("expenses");

  const oldIncome = (oldPayments._sum.amount ?? zero())
    .plus(oldSales._sum.amount ?? zero())
    .minus(oldRefunds._sum.amount ?? zero());
  const oldSpent = oldExpenses._sum.amount ?? zero();

  return {
    month,
    today,
    previous: {
      income: oldIncome.toFixed(2),
      expenses: oldSpent.toFixed(2),
      profit: oldIncome.minus(oldSpent).toFixed(2),
      newCustomers: oldCustomers,
      ...before,
    },
    income: income.toFixed(2),
    expenses: spent.toFixed(2),
    profit: income.minus(spent).toFixed(2),
    visits: visits.reduce((total, v) => total + v.visits, 0),
    active: active.map((m) => person(m.last.customer, `Hasta ${shortDay(civilDay(m.last.endDate))}`)),
    expiring: active
      .filter((m) => civilDay(m.last.endDate) <= soon)
      .map((m) => person(m.last.customer, `Vence ${shortDay(civilDay(m.last.endDate))}`)),
    newCustomers: customers.map((c) => person(c, `Alta ${shortDay(localDay(c.createdAt))}`)),
    categories: [...categories]
      .map(([category, amount]) => ({ category, amount: amount.toFixed(2) }))
      .sort((a, b) => Number(b.amount) - Number(a.amount)),
    days: [...days.values()].map((d) => ({ ...d, income: d.income.toFixed(2), expenses: d.expenses.toFixed(2) })),
  };
}
