import "server-only";
import { REPORT_PAGE_SIZE } from "@/lib/report-filters";
import { reportScope } from "./report-scope";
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

type Method = "CASH" | "TRANSFER";
type Range = { gte: Date; lt: Date };

/**
 * Patrón ILIKE igual al de `contains` de Prisma (que no escapa `%` ni `_`), para que la pantalla y el CSV, que sigue
 * usando Prisma, encuentren las mismas filas. Va como parámetro, nunca concatenado en el SQL.
 */
const likePattern = (q: string) => `%${q}%`;

/**
 * Movimientos del reporte (cobros confirmados de membresías y productos, y compensaciones en negativo) con los mismos
 * filtros que `reportScope`: gimnasio, método, empleado (STAFF solo los propios) y búsqueda por id, empleado o turno.
 * Cada fila conserva los datos que necesitan los agregados: membresía, venta y tipo de origen.
 */
export function reportMovements(gymId: string, range: Range, method: string, employee: string, q: string) {
  const from = range.gte.toISOString(),
    to = range.lt.toISOString();
  const inRange = (column: Prisma.Sql) =>
    Prisma.sql`${column} >= ${from}::timestamptz AND ${column} < ${to}::timestamptz`;
  const byMethod = (column: Prisma.Sql) =>
    method ? Prisma.sql`AND ${column} = ${method}::"PaymentMethod"` : Prisma.empty;
  const pattern = likePattern(q);
  const like = (column: Prisma.Sql) => Prisma.sql`${column} ILIKE ${pattern}`;
  return Prisma.sql`
    SELECT p.id, p.id AS "originalId", p.amount, p.method::text AS method, p."decidedAt" AS at,
           u.id AS "employeeId", u.name AS "employeeName", p."cashShiftId" AS shift, 'Membresía' AS source,
           'payment' AS kind, p."membershipId", NULL::text AS "saleId"
      FROM "Payment" p JOIN "User" u ON u.id = p."recordedById"
     WHERE p."gymId" = ${gymId} AND p.status = 'CONFIRMED' AND ${inRange(Prisma.sql`p."decidedAt"`)}
       ${byMethod(Prisma.sql`p.method`)}
       ${employee ? Prisma.sql`AND p."recordedById" = ${employee}` : Prisma.empty}
       ${q ? Prisma.sql`AND (${like(Prisma.sql`p.id`)} OR ${like(Prisma.sql`u.name`)} OR ${like(Prisma.sql`p."cashShiftId"`)})` : Prisma.empty}
    UNION ALL
    SELECT sp.id, sp.id, sp.amount, sp.method::text, COALESCE(sp."decidedAt", sp."createdAt"),
           u.id, u.name, sp."cashShiftId", 'Producto', 'sale', NULL, sp."saleId"
      FROM "SalePayment" sp JOIN "Sale" s ON s.id = sp."saleId" JOIN "User" u ON u.id = s."actorId"
     WHERE sp."gymId" = ${gymId} AND sp.status = 'CONFIRMED'
       AND ((sp.method = 'CASH' AND ${inRange(Prisma.sql`sp."createdAt"`)}) OR (sp.method = 'TRANSFER' AND ${inRange(Prisma.sql`sp."decidedAt"`)}))
       ${byMethod(Prisma.sql`sp.method`)}
       ${employee ? Prisma.sql`AND s."actorId" = ${employee}` : Prisma.empty}
       ${q ? Prisma.sql`AND (${like(Prisma.sql`sp.id`)} OR ${like(Prisma.sql`u.name`)} OR ${like(Prisma.sql`sp."cashShiftId"`)})` : Prisma.empty}
    UNION ALL
    SELECT c.id, COALESCE(c."paymentId", c."salePaymentId"), -c.amount, c.method::text, c."createdAt",
           u.id, u.name, c."cashShiftId",
           CASE WHEN c.kind = 'VOID' THEN 'Anulación' ELSE 'Devolución' END
             || CASE WHEN c."paymentId" IS NOT NULL THEN ' membresía' ELSE ' producto' END,
           'compensation', NULL, NULL
      FROM "Compensation" c
      LEFT JOIN "Payment" op ON op.id = c."paymentId"
      LEFT JOIN "SalePayment" osp ON osp.id = c."salePaymentId"
      LEFT JOIN "Sale" os ON os.id = osp."saleId"
      JOIN "User" u ON u.id = COALESCE(op."recordedById", os."actorId")
     WHERE c."gymId" = ${gymId} AND ${inRange(Prisma.sql`c."createdAt"`)}
       ${byMethod(Prisma.sql`c.method`)}
       ${employee ? Prisma.sql`AND (op."recordedById" = ${employee} OR os."actorId" = ${employee})` : Prisma.empty}
       ${q ? Prisma.sql`AND (${like(Prisma.sql`c.id`)} OR ${like(Prisma.sql`c."paymentId"`)} OR ${like(Prisma.sql`c."salePaymentId"`)} OR ${like(Prisma.sql`c."cashShiftId"`)} OR ${like(Prisma.sql`u.name`)})` : Prisma.empty}`;
}

type Totals = {
  count: number;
  total: Prisma.Decimal;
  cash: Prisma.Decimal;
  transfer: Prisma.Decimal;
  unassigned: Prisma.Decimal;
  refunds: Prisma.Decimal;
  discounts: Prisma.Decimal;
};
type Row = {
  id: string;
  originalId: string;
  amount: Prisma.Decimal;
  method: Method;
  at: Date;
  employeeId: string;
  employeeName: string;
  shift: string | null;
  source: string;
};

/**
 * Reporte comercial. Los importes se agregan en PostgreSQL (sumas exactas `numeric`) y solo viaja la página visible;
 * la instantánea RepeatableRead mantiene totales, desgloses y página coherentes entre sí.
 */
export async function getCommercialReport(ctx: AuthContext, from = todayGuatemala(), to = from, input: unknown = {}) {
  const range = reportRange(from, to);
  const own = ctx.user.role === "STAFF";
  const scope = reportScope(ctx, range, input);
  const { filters, employee } = scope;
  const gymId = ctx.gym.id;
  const m = reportMovements(gymId, range, filters.method, employee, filters.q);
  // Período anterior de la misma duración, con los mismos filtros: base de la comparación de la pantalla.
  const span = range.lt.getTime() - range.gte.getTime();
  const before = { gte: new Date(range.gte.getTime() - span), lt: range.gte };
  const mBefore = reportMovements(gymId, before, filters.method, employee, filters.q);
  const today = new Date(todayGuatemala());
  return getDb().$transaction(
    async (tx) => {
      const [totals] = await tx.$queryRaw<Totals[]>(Prisma.sql`
        WITH m AS (${m})
        SELECT count(*)::int AS count,
               COALESCE(sum(amount), 0) AS total,
               COALESCE(sum(amount) FILTER (WHERE method = 'CASH'), 0) AS cash,
               COALESCE(sum(amount) FILTER (WHERE method = 'TRANSFER'), 0) AS transfer,
               COALESCE(sum(amount) FILTER (WHERE method = 'CASH' AND shift IS NULL), 0) AS unassigned,
               COALESCE(-sum(amount) FILTER (WHERE kind = 'compensation'), 0) AS refunds,
               (SELECT COALESCE(sum(COALESCE(ms."basePrice", ms."appliedPrice") - ms."appliedPrice"), 0)
                  FROM "Membership" ms
                 WHERE ms."gymId" = ${gymId} AND ms.id IN (SELECT "membershipId" FROM m WHERE kind = 'payment'))
             + (SELECT COALESCE(sum(s."discountAmount"), 0)
                  FROM "Sale" s
                 WHERE s."gymId" = ${gymId} AND s.id IN (SELECT "saleId" FROM m WHERE kind = 'sale')) AS discounts
          FROM m`);
      const shifts = await tx.$queryRaw<{ id: string; amount: Prisma.Decimal; count: number }[]>(Prisma.sql`
        WITH m AS (${m})
        SELECT COALESCE(shift, 'Sin turno') AS id, sum(amount) AS amount, count(*)::int AS count
          FROM m GROUP BY 1 ORDER BY 1`);
      const employees = await tx.$queryRaw<{ name: string; amount: Prisma.Decimal; count: number }[]>(Prisma.sql`
        WITH m AS (${m})
        SELECT min("employeeName") AS name, sum(amount) AS amount, count(*)::int AS count
          FROM m GROUP BY "employeeId" ORDER BY 1, "employeeId"`);
      const daily = await tx.$queryRaw<{ day: string; amount: Prisma.Decimal }[]>(Prisma.sql`
        WITH m AS (${m})
        SELECT to_char(at AT TIME ZONE 'America/Guatemala', 'YYYY-MM-DD') AS day, sum(amount) AS amount
          FROM m GROUP BY 1 ORDER BY 1`);
      // Unidades vendidas menos las devueltas en compensaciones del mismo período; nombre de la venta más reciente.
      const products = await tx.$queryRaw<{ name: string; quantity: number }[]>(Prisma.sql`
        WITH m AS (${m}),
        units AS (
          SELECT si."productId", si.name, si.quantity, m.at
            FROM m JOIN "SaleItem" si ON si."saleId" = m."saleId" AND si."gymId" = ${gymId}
           WHERE m.kind = 'sale'
          UNION ALL
          SELECT si."productId", si.name, -ci.quantity, m.at
            FROM m
            JOIN "CompensationItem" ci ON ci."compensationId" = m.id AND ci."gymId" = ${gymId}
            JOIN "SaleItem" si ON si.id = ci."saleItemId" AND si."gymId" = ${gymId}
           WHERE m.kind = 'compensation'
        )
        SELECT (array_agg(name ORDER BY at DESC))[1] AS name, sum(quantity)::int AS quantity
          FROM units GROUP BY "productId" ORDER BY quantity DESC, name LIMIT 10`);
      const rows = await tx.$queryRaw<Row[]>(Prisma.sql`
        WITH m AS (${m})
        SELECT id, "originalId", amount, method, at, "employeeId", "employeeName", shift, source
          FROM m ORDER BY at DESC, id COLLATE "C"
         LIMIT ${REPORT_PAGE_SIZE} OFFSET ${(filters.page - 1) * REPORT_PAGE_SIZE}`);

      const [beforeTotals] = await tx.$queryRaw<{ total: Prisma.Decimal; count: number }[]>(Prisma.sql`
        WITH m AS (${mBefore}) SELECT COALESCE(sum(amount), 0) AS total, count(*)::int AS count FROM m`);
      const employeeFilter = employee ? Prisma.sql`AND "actorId" = ${employee}` : Prisma.empty;
      const [attendance, [attended], [beforeVisits], pending, pendingSales, customers, active, expired, upcoming] =
        await Promise.all([
          tx.$queryRaw<{ day: string; visits: number; customers: number }[]>(
            Prisma.sql`SELECT to_char("createdAt" AT TIME ZONE 'America/Guatemala', 'YYYY-MM-DD') AS day, count(*)::int AS visits, count(DISTINCT "customerId")::int AS customers FROM "Attendance" WHERE "gymId" = ${gymId} AND "createdAt" >= ${range.gte.toISOString()}::timestamptz AND "createdAt" < ${range.lt.toISOString()}::timestamptz ${employeeFilter} GROUP BY day ORDER BY day`,
          ),
          tx.$queryRaw<{ count: number }[]>(
            Prisma.sql`SELECT count(DISTINCT "customerId")::int AS count FROM "Attendance" WHERE "gymId" = ${gymId} AND "createdAt" >= ${range.gte.toISOString()}::timestamptz AND "createdAt" < ${range.lt.toISOString()}::timestamptz ${employeeFilter}`,
          ),
          tx.$queryRaw<{ count: number }[]>(
            Prisma.sql`SELECT count(*)::int AS count FROM "Attendance" WHERE "gymId" = ${gymId} AND "createdAt" >= ${before.gte.toISOString()}::timestamptz AND "createdAt" < ${before.lt.toISOString()}::timestamptz ${employeeFilter}`,
          ),
          tx.payment.count({ where: { ...scope.payment, status: "PENDING" } }),
          tx.salePayment.count({ where: { ...scope.salePayment, status: "PENDING" } }),
          own ? Promise.resolve(null) : tx.customer.count({ where: { gymId, createdAt: range } }),
          tx.membership.count({
            where: { gymId, status: "ACTIVE", startDate: { lte: today }, endDate: { gte: today } },
          }),
          tx.membership.count({
            where: { gymId, OR: [{ status: "EXPIRED" }, { status: "ACTIVE", endDate: { lt: today } }] },
          }),
          tx.membership.findMany({
            where: {
              gymId,
              status: "ACTIVE",
              startDate: { lte: today },
              endDate: { gte: today, lte: new Date(today.getTime() + 7 * 86400000) },
            },
            select: { id: true, endDate: true, customer: { select: { id: true, firstName: true, lastName: true } } },
            orderBy: { endDate: "asc" },
            take: 20,
          }),
        ]);

      const money = (value: Prisma.Decimal) => new Prisma.Decimal(value).toFixed(2);
      return {
        attendance,
        attended: attended.count,
        /** Período anterior de la misma duración y filtros: solo para comparar; sin base no se inventa un porcentaje. */
        previous: {
          from: before.gte,
          to: new Date(before.lt.getTime() - 1),
          total: new Prisma.Decimal(beforeTotals.total).toFixed(2),
          movements: beforeTotals.count,
          visits: beforeVisits.count,
        },
        shifts: shifts.map((s) => ({ ...s, amount: money(s.amount) })),
        rowCount: totals.count,
        page: filters.page,
        gross: new Prisma.Decimal(totals.total).plus(totals.refunds).toFixed(2),
        refunds: money(totals.refunds),
        discounts: money(totals.discounts),
        total: money(totals.total),
        cash: money(totals.cash),
        transfer: money(totals.transfer),
        pending: pending + pendingSales,
        visits: attendance.reduce((n, d) => n + d.visits, 0),
        customers,
        active,
        expired,
        upcoming,
        unassigned: money(totals.unassigned),
        daily: daily.map((d) => ({ day: d.day, amount: money(d.amount) })),
        employees: employees.map((e) => ({ ...e, amount: money(e.amount) })),
        products,
        rows: rows.map((r) => ({
          id: r.id,
          originalId: r.originalId,
          amount: money(r.amount),
          method: r.method,
          at: r.at,
          employee: { id: r.employeeId, name: r.employeeName },
          shift: r.shift,
          source: r.source,
        })),
      };
    },
    { isolationLevel: "RepeatableRead" },
  );
}
