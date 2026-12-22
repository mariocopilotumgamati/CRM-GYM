import "server-only";
import { Prisma } from "@/generated/prisma/client";
import type { AuthContext } from "@/lib/auth/types";
import { getDb } from "@/lib/db";
import { todayGuatemala } from "@/lib/membership-rules";
import {
  monthDays,
  peopleList,
  PEOPLE_PREVIEW,
  previousPeriod,
  resolveMonth,
  type HomeOverview,
  type Person,
} from "@/lib/home-month";

type MemberRow = { id: string; firstName: string; lastName: string; last_end: Date };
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
  const soon = civilDay(new Date(asDate(today).getTime() + 7 * 86400000));
  // Un socio cuenta una vez: activo si alguna membresía vigente ya empezó; «por vencer» si la más lejana termina en
  // 7 días o menos (una renovación ya pagada lo saca de la lista). Mismas reglas que el cálculo anterior en memoria.
  const activeMembers = Prisma.sql`SELECT c.id, c."firstName", c."lastName", min(m."endDate") AS first_end, max(m."endDate") AS last_end, bool_or(m."startDate" <= ${today}::date) AS started
    FROM "Membership" m JOIN "Customer" c ON c.id = m."customerId" AND c."gymId" = m."gymId"
    WHERE m."gymId" = ${gymId} AND m.status = 'ACTIVE' AND m."endDate" >= ${today}::date AND c."isActive"
    GROUP BY c.id, c."firstName", c."lastName"`;
  const [
    incomeByDay,
    expensesByDay,
    customers,
    endings,
    visits,
    [memberCounts],
    activePreview,
    expiringPreview,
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
        // Socios activos contados en SQL (antes se traían todas sus membresías vigentes para contarlas en memoria).
        tx.$queryRaw<{ active: number; expiring: number }[]>(
          Prisma.sql`WITH m AS (${activeMembers}) SELECT count(*) FILTER (WHERE started)::int AS active, count(*) FILTER (WHERE started AND last_end <= ${soon}::date)::int AS expiring FROM m`,
        ),
        tx.$queryRaw<MemberRow[]>(
          Prisma.sql`WITH m AS (${activeMembers}) SELECT id, "firstName", "lastName", last_end FROM m WHERE started ORDER BY first_end, last_end, id LIMIT ${PEOPLE_PREVIEW}`,
        ),
        tx.$queryRaw<MemberRow[]>(
          Prisma.sql`WITH m AS (${activeMembers}) SELECT id, "firstName", "lastName", last_end FROM m WHERE started AND last_end <= ${soon}::date ORDER BY first_end, last_end, id LIMIT ${PEOPLE_PREVIEW}`,
        ),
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
    active: peopleList(
      activePreview.map((m) => person(m, `Hasta ${shortDay(civilDay(m.last_end))}`)),
      memberCounts?.active ?? 0,
    ),
    expiring: peopleList(
      expiringPreview.map((m) => person(m, `Vence ${shortDay(civilDay(m.last_end))}`)),
      memberCounts?.expiring ?? 0,
    ),
    newCustomers: peopleList(customers.map((c) => person(c, `Alta ${shortDay(localDay(c.createdAt))}`))),
    categories: [...categories]
      .map(([category, amount]) => ({ category, amount: amount.toFixed(2) }))
      .sort((a, b) => Number(b.amount) - Number(a.amount)),
    days: [...days.values()].map((d) => ({
      ...d,
      income: d.income.toFixed(2),
      expenses: d.expenses.toFixed(2),
      newCustomers: peopleList(d.newCustomers),
      expirations: peopleList(d.expirations),
    })),
  };
}
