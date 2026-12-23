import "server-only";
import { getDb } from "@/lib/db";
import type { AuthContext } from "@/lib/auth/session";
import { recentLocalDays } from "@/lib/time";
import { todayGuatemala } from "@/lib/membership-rules";
import { cashTotals, expectedCash } from "./cash";

const ATTENDANCE_RISK_DAYS = 14;

/** Context comes exclusively from the validated server session; never from form/query data. */
export async function getDashboardData(context: AuthContext) {
  const db = getDb();
  const admin = context.user.role === "ADMIN";
  const userWhere = { gymId: context.gym.id, ...(admin ? {} : { id: context.user.id }) };
  const sessionWhere = {
    gymId: context.gym.id,
    expiresAt: { gt: new Date() },
    user: { isActive: true },
    ...(admin ? {} : { userId: context.user.id }),
  };
  const activityWhere = { gymId: context.gym.id, ...(admin ? {} : { actorId: context.user.id }) };
  const days = recentLocalDays();
  const attendanceRiskCutoff = new Date(Date.now() - ATTENDANCE_RISK_DAYS * 86_400_000);
  const [usersCount, activeUsersCount, activeSessionsCount, activity, users, ...dailyCounts] = await db.$transaction([
    db.user.count({ where: userWhere }),
    db.user.count({ where: { ...userWhere, isActive: true } }),
    db.session.count({ where: sessionWhere }),
    db.auditLog.findMany({
      where: activityWhere,
      orderBy: { createdAt: "desc" },
      take: 8,
      select: { id: true, action: true, createdAt: true, actor: { select: { name: true } } },
    }),
    db.user.findMany({
      where: userWhere,
      orderBy: { createdAt: "asc" },
      take: 100,
      select: { id: true, name: true, email: true, role: true, isActive: true, createdAt: true },
    }),
    ...days.map((day) =>
      db.auditLog.count({
        where: { ...activityWhere, createdAt: { gte: day.start, lt: day.end } },
      }),
    ),
  ]);
  const today = new Date(`${todayGuatemala()}T00:00:00Z`);
  const inSevenDays = new Date(today.getTime() + 7 * 86400000);
  const operational = await db.$transaction(async (tx) => {
    const openShift = await tx.cashShift.findFirst({
      where: { gymId: context.gym.id, actorId: context.user.id, closedAt: null },
      include: { actor: { select: { name: true } } },
      orderBy: { openedAt: "desc" },
    });
    const [pendingMembershipPayments, pendingSalePayments, expiring, attendance, products, attendanceRisk] =
      await Promise.all([
        tx.payment.count({
          where: { gymId: context.gym.id, status: "PENDING", ...(admin ? {} : { recordedById: context.user.id }) },
        }),
        tx.salePayment.count({
          where: { gymId: context.gym.id, status: "PENDING", ...(admin ? {} : { sale: { actorId: context.user.id } }) },
        }),
        tx.membership.findMany({
          where: {
            gymId: context.gym.id,
            OR: [
              { status: "EXPIRED", endDate: { lte: inSevenDays } },
              { status: "ACTIVE", endDate: { gte: today, lte: inSevenDays } },
              { status: "FROZEN", endDate: { gte: today, lte: inSevenDays } },
            ],
          },
          include: {
            customer: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                whatsapp: true,
                phone: true,
                communicationConsent: true,
                isActive: true,
              },
            },
          },
          orderBy: [{ endDate: "asc" }, { createdAt: "desc" }],
          take: 8,
        }),
        tx.attendance.findMany({
          where: { gymId: context.gym.id, ...(admin ? {} : { actorId: context.user.id }) },
          include: {
            customer: { select: { id: true, firstName: true, lastName: true } },
            actor: { select: { name: true } },
          },
          orderBy: { createdAt: "desc" },
          take: 8,
        }),
        tx.product.findMany({
          where: { gymId: context.gym.id, isActive: true, stock: { gt: 0 } },
          select: { id: true, name: true, category: true, price: true, stock: true, reservedStock: true },
          orderBy: [{ stock: "desc" }, { name: "asc" }],
          take: 8,
        }),
        tx.$queryRaw<
          Array<{
            id: string;
            code: string;
            firstName: string;
            lastName: string;
            whatsapp: string;
            communicationConsent: boolean;
            lastVisitedAt: Date;
          }>
        >`
        SELECT c."id", c."code", c."firstName", c."lastName", c."whatsapp", c."communicationConsent", last_visit."createdAt" AS "lastVisitedAt"
        FROM "Customer" c
        JOIN LATERAL (
          SELECT a."createdAt"
          FROM "Attendance" a
          WHERE a."gymId" = c."gymId" AND a."customerId" = c."id"
          ORDER BY a."createdAt" DESC
          LIMIT 1
        ) last_visit ON last_visit."createdAt" < ${attendanceRiskCutoff}
        WHERE c."gymId" = ${context.gym.id} AND c."isActive" = true
          AND EXISTS (
            SELECT 1 FROM "Membership" m
            WHERE m."gymId" = c."gymId" AND m."customerId" = c."id"
              AND m."status" = 'ACTIVE' AND m."startDate" <= ${today} AND m."endDate" >= ${today}
          )
        ORDER BY last_visit."createdAt" ASC
        LIMIT 8
      `,
      ]);
    let shift = null;
    if (openShift) {
      const totals = await cashTotals(tx, context.gym.id, openShift.id);
      shift = {
        id: openShift.id,
        owner: openShift.actor.name,
        opening: openShift.opening.toFixed(2),
        income: totals.memberships.plus(totals.sales).plus(totals.incomes).toFixed(2),
        cash: totals.memberships.plus(totals.sales).toFixed(2),
        transfer: "0.00",
        expenses: totals.expenses.toFixed(2),
        expected: expectedCash(openShift.opening, totals).toFixed(2),
      };
    }
    return {
      openShift: shift,
      pending: pendingMembershipPayments + pendingSalePayments,
      expiring,
      attendance,
      products,
      attendanceRisk,
    };
  });
  return {
    usersCount,
    activeUsersCount,
    activeSessionsCount,
    recentActivity: activity.map((entry) => ({
      id: entry.id,
      action: entry.action,
      actorName: entry.actor?.name ?? "Sistema",
      createdAt: entry.createdAt,
    })),
    weeklyActivity: days.map((day, index) => ({ label: day.label, count: dailyCounts[index] })),
    users,
    attendanceRiskDays: ATTENDANCE_RISK_DAYS,
    ...operational,
  };
}

/**
 * Cifras reales para la portada: visitas de hoy (STAFF solo las que registró), conteos del catálogo y los productos con
 * existencia disponible igual o menor al mínimo. Todo filtrado por el gimnasio de la sesión.
 */
export async function getHomeSnapshot(context: AuthContext) {
  const db = getDb();
  const gymId = context.gym.id;
  const own = context.user.role === "STAFF" ? { actorId: context.user.id } : {};
  const dayStart = new Date(`${todayGuatemala()}T00:00:00-06:00`);
  const [visitsToday, customers, plans, products, lowStock] = await Promise.all([
    db.attendance.count({ where: { gymId, createdAt: { gte: dayStart }, ...own } }),
    db.customer.count({ where: { gymId, isActive: true } }),
    db.membershipPlan.count({ where: { gymId, isActive: true } }),
    db.product.count({ where: { gymId, isActive: true } }),
    db.$queryRaw<{ id: string; name: string; category: string; available: number; total: number }[]>`
      SELECT id, name, category, (stock - "reservedStock")::int AS available, count(*) OVER ()::int AS total
        FROM "Product"
       WHERE "gymId" = ${gymId} AND "isActive" = true AND stock - "reservedStock" <= "minimumStock"
       ORDER BY stock - "reservedStock", name LIMIT 4`,
  ]);
  return {
    visitsToday,
    customers,
    plans,
    products,
    lowStock: lowStock.map(({ id, name, category, available }) => ({ id, name, category, available })),
    lowStockTotal: lowStock[0]?.total ?? 0,
  };
}

/** Avance de la guía inicial del gimnasio (logo, WhatsApp, planes, recepción y socios). El gymId sale de la sesión. */
export async function getSetupProgress(gymId: string) {
  const db = getDb();
  const [gym, logo, plans, staff, customers] = await Promise.all([
    db.gym.findUniqueOrThrow({ where: { id: gymId }, select: { whatsapp: true } }),
    db.gymLogo.count({ where: { gymId } }),
    db.membershipPlan.count({ where: { gymId, isActive: true } }),
    db.user.count({ where: { gymId, role: "STAFF", isActive: true } }),
    db.customer.count({ where: { gymId } }),
  ]);
  return { gym, logo, plans, staff, customers };
}
