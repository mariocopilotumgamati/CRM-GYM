import "server-only";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import type { AuthContext } from "@/lib/auth/types";
import { AppError } from "@/lib/errors";
import { civilDate, todayGuatemala } from "@/lib/membership-rules";
import { reportRange } from "./reports";
import { lockGym } from "@/lib/tenant-lock";
import { assertAdmin } from "@/lib/auth/roles";

function admin(ctx: AuthContext) {
  assertAdmin(ctx, "Solo ADMIN puede consultar o registrar gastos.");
}
const conflict = () => new AppError("EXPENSE_CONFLICT", "El gasto o la solicitud cambió. Recarga la pantalla.", 409);
const category = z.string().trim().min(1).max(80);
export async function createExpense(ctx: AuthContext, input: unknown) {
  admin(ctx);
  const d = z
    .object({
      category,
      description: z.string().trim().min(3).max(500),
      amount: z
        .string()
        .regex(/^\d{1,8}(\.\d{1,2})?$/)
        .refine((v) => /[1-9]/.test(v)),
      paidAt: civilDate.refine((v) => v <= todayGuatemala(), "No se admiten gastos futuros."),
      method: z.enum(["CASH", "TRANSFER"]),
      requestKey: z.string().uuid(),
    })
    .parse(input);
  const paidAt = new Date(`${d.paidAt}T00:00:00-06:00`);
  return getDb().$transaction(async (tx) => {
    await lockGym(tx, ctx.gym.id);
    const old = await tx.expense.findUnique({
      where: { gymId_requestKey: { gymId: ctx.gym.id, requestKey: d.requestKey } },
    });
    if (old) {
      if (
        old.createdById !== ctx.user.id ||
        old.category !== d.category ||
        old.description !== d.description ||
        !old.amount.equals(d.amount) ||
        old.method !== d.method ||
        old.paidAt.getTime() !== paidAt.getTime()
      )
        throw conflict();
      return old.id;
    }
    const expense = await tx.expense.create({ data: { ...d, paidAt, gymId: ctx.gym.id, createdById: ctx.user.id } });
    await tx.auditLog.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        entity: "Expense",
        entityId: expense.id,
        action: "EXPENSE_CREATED",
        metadata: { ...d, amount: expense.amount.toFixed(2) },
      },
    });
    return expense.id;
  });
}

export async function voidExpense(ctx: AuthContext, input: unknown) {
  admin(ctx);
  const d = z
    .object({ id: z.string().min(1), reason: z.string().trim().min(10).max(500), requestKey: z.string().uuid() })
    .parse(input);
  return getDb().$transaction(async (tx) => {
    await lockGym(tx, ctx.gym.id);
    const old = await tx.expense.findFirst({ where: { gymId: ctx.gym.id, voidRequestKey: d.requestKey } });
    if (old) {
      if (old.id !== d.id || old.voidReason !== d.reason || old.voidedById !== ctx.user.id) throw conflict();
      return old.id;
    }
    const expense = await tx.expense.findFirst({ where: { id: d.id, gymId: ctx.gym.id, voidedAt: null } });
    if (!expense) throw conflict();
    await tx.expense.update({
      where: { id: expense.id, gymId: ctx.gym.id },
      data: { voidedAt: new Date(), voidRequestKey: d.requestKey, voidReason: d.reason, voidedById: ctx.user.id },
    });
    await tx.auditLog.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        entity: "Expense",
        entityId: expense.id,
        action: "EXPENSE_VOIDED",
        metadata: { reason: d.reason, requestKey: d.requestKey, amount: expense.amount.toFixed(2) },
      },
    });
    return expense.id;
  });
}

export async function getExpenses(ctx: AuthContext, from: string, to: string, input: unknown = {}) {
  admin(ctx);
  const filters = z
    .object({
      category: z.string().trim().max(80).default(""),
      method: z.enum(["", "CASH", "TRANSFER"]).default(""),
      status: z.enum(["active", "voided", "all"]).default("active"),
      page: z.coerce.number().int().min(1).max(100000).default(1),
    })
    .parse(input);
  const where: Prisma.ExpenseWhereInput = {
    gymId: ctx.gym.id,
    paidAt: reportRange(from, to),
    ...(filters.category ? { category: filters.category } : {}),
    ...(filters.method ? { method: filters.method } : {}),
    ...(filters.status === "all" ? {} : { voidedAt: filters.status === "active" ? null : { not: null } }),
  };
  return getDb().$transaction(
    async (tx) => {
      const [rows, count, totals] = await Promise.all([
        tx.expense.findMany({
          where,
          orderBy: [{ paidAt: "desc" }, { id: "desc" }],
          skip: (filters.page - 1) * 25,
          take: 25,
          include: { createdBy: { select: { name: true } } },
        }),
        tx.expense.count({ where }),
        tx.expense.groupBy({
          by: ["category"],
          where: { ...where, voidedAt: null, ...(filters.status === "voided" ? { id: "" } : {}) },
          _sum: { amount: true },
          orderBy: { category: "asc" },
        }),
      ]);
      return {
        rows,
        count,
        filters,
        totals: totals.map((t) => ({
          category: t.category,
          amount: (t._sum.amount ?? new Prisma.Decimal(0)).toFixed(2),
        })),
        total: totals.reduce((sum, t) => sum.plus(t._sum.amount ?? 0), new Prisma.Decimal(0)).toFixed(2),
      };
    },
    { isolationLevel: "RepeatableRead" },
  );
}

/** Categorías de gasto ya usadas en el gimnasio (hasta 30), para sugerirlas en el formulario. */
export function listExpenseCategories(ctx: AuthContext) {
  return getDb().expense.findMany({
    where: { gymId: ctx.gym.id },
    distinct: ["category"],
    select: { category: true },
    orderBy: { category: "asc" },
    take: 30,
  });
}
