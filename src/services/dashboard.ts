import "server-only";
import { getDb } from "@/lib/db";
import type { AuthContext } from "@/lib/auth/session";
import { recentLocalDays } from "@/lib/time";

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
    ...days.map((day) => db.auditLog.count({
      where: { ...activityWhere, createdAt: { gte: day.start, lt: day.end } },
    })),
  ]);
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
  };
}
