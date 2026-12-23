import "server-only";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { AuthContext } from "@/lib/auth/types";
import { lockGym } from "@/lib/tenant-lock";
import { assertAdmin } from "@/lib/auth/roles";
const money = z.string().regex(/^\d{1,8}(\.\d{1,2})?$/);
const conflict = () => new AppError("CASH_CONFLICT", "El turno cambió o no pertenece a tu usuario. Recarga Caja.", 409);

export async function cashTotals(tx: Prisma.TransactionClient, gymId: string, id: string) {
  const [memberships, sales, incomes, expenses, refunds] = await Promise.all([
    tx.payment.aggregate({
      where: { gymId, cashShiftId: id, method: "CASH", status: "CONFIRMED" },
      _sum: { amount: true },
      _count: true,
    }),
    tx.salePayment.aggregate({
      where: { gymId, cashShiftId: id, method: "CASH", status: "CONFIRMED" },
      _sum: { amount: true },
      _count: true,
    }),
    tx.cashMovement.aggregate({
      where: { gymId, cashShiftId: id, type: "INCOME" },
      _sum: { amount: true },
      _count: true,
    }),
    tx.cashMovement.aggregate({
      where: { gymId, cashShiftId: id, type: "EXPENSE" },
      _sum: { amount: true },
      _count: true,
    }),
    tx.compensation.aggregate({
      where: { gymId, cashShiftId: id, method: "CASH" },
      _sum: { amount: true },
      _count: true,
    }),
  ]);
  return {
    memberships: memberships._sum.amount ?? new Prisma.Decimal(0),
    sales: sales._sum.amount ?? new Prisma.Decimal(0),
    incomes: incomes._sum.amount ?? new Prisma.Decimal(0),
    expenses: expenses._sum.amount ?? new Prisma.Decimal(0),
    refunds: refunds._sum.amount ?? new Prisma.Decimal(0),
    refundCount: refunds._count,
    count: memberships._count + sales._count,
  };
}
export function expectedCash(opening: Prisma.Decimal, totals: Awaited<ReturnType<typeof cashTotals>>) {
  return opening
    .plus(totals.memberships)
    .plus(totals.sales)
    .plus(totals.incomes)
    .minus(totals.expenses)
    .minus(totals.refunds);
}
export async function openCash(ctx: AuthContext, input: unknown) {
  const d = z.object({ opening: money, requestKey: z.string().uuid() }).parse(input);
  return getDb().$transaction(async (tx) => {
    await lockGym(tx, ctx.gym.id);
    const old = await tx.cashShift.findUnique({ where: { requestKey: d.requestKey } });
    if (old) {
      if (old.gymId !== ctx.gym.id || old.actorId !== ctx.user.id || !old.opening.equals(d.opening)) throw conflict();
      return old.id;
    }
    if (await tx.cashShift.findFirst({ where: { gymId: ctx.gym.id, actorId: ctx.user.id, closedAt: null } }))
      throw conflict();
    const shift = await tx.cashShift.create({ data: { gymId: ctx.gym.id, actorId: ctx.user.id, ...d } });
    await tx.auditLog.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: "CASH_OPENED",
        entity: "CashShift",
        entityId: shift.id,
        metadata: { opening: shift.opening.toFixed(2) },
      },
    });
    return shift.id;
  });
}
export async function closeCash(ctx: AuthContext, input: unknown) {
  const d = z
    .object({ id: z.string().min(1), counted: money, note: z.string().trim().max(500).default("") })
    .parse(input);
  return getDb().$transaction(async (tx) => {
    await lockGym(tx, ctx.gym.id);
    const shift = await tx.cashShift.findFirst({ where: { id: d.id, gymId: ctx.gym.id, actorId: ctx.user.id } });
    if (!shift) throw conflict();
    if (shift.closedAt) {
      if (!shift.counted?.equals(d.counted) || shift.note !== d.note) throw conflict();
      return shift.id;
    }
    const totals = await cashTotals(tx, ctx.gym.id, shift.id);
    const expected = expectedCash(shift.opening, totals);
    const difference = new Prisma.Decimal(d.counted).minus(expected);
    if (!difference.isZero() && d.note.length < 10)
      throw new AppError("CASH_REASON", "Explica la diferencia con al menos 10 caracteres.", 400);
    await tx.cashShift.update({
      where: { id: shift.id },
      data: { expected, counted: d.counted, difference, note: d.note, closedAt: new Date() },
    });
    await tx.auditLog.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: "CASH_CLOSED",
        entity: "CashShift",
        entityId: shift.id,
        metadata: {
          expected: expected.toFixed(2),
          counted: d.counted,
          difference: difference.toFixed(2),
          note: d.note,
        },
      },
    });
    return shift.id;
  });
}

export async function addCashMovement(ctx: AuthContext, input: unknown) {
  assertAdmin(ctx, "Solo ADMIN puede registrar entradas/salidas extra.");
  const d = z
    .object({
      cashShiftId: z.string().min(1),
      type: z.enum(["INCOME", "EXPENSE"]),
      amount: money.refine((value) => /[1-9]/.test(value), "El monto debe ser mayor que cero."),
      reason: z.string().trim().min(10, "El motivo debe tener al menos 10 caracteres.").max(500),
      requestKey: z.string().uuid(),
    })
    .parse(input);
  return getDb().$transaction(async (tx) => {
    // Comparte el bloqueo de cobros y cierres: saldo, idempotencia y escritura son atómicos.
    await lockGym(tx, ctx.gym.id);
    const old = await tx.cashMovement.findUnique({ where: { requestKey: d.requestKey } });
    if (old) {
      if (
        old.gymId !== ctx.gym.id ||
        old.cashShiftId !== d.cashShiftId ||
        old.actorId !== ctx.user.id ||
        old.type !== d.type ||
        !old.amount.equals(d.amount) ||
        old.reason !== d.reason
      )
        throw conflict();
      return old.id;
    }
    const shift = await tx.cashShift.findFirst({ where: { id: d.cashShiftId, gymId: ctx.gym.id, closedAt: null } });
    if (!shift)
      throw new AppError("CASH_CONFLICT", "El turno no existe, ya fue cerrado o no pertenece a este gimnasio.", 409);
    if (d.type === "EXPENSE") {
      const available = expectedCash(shift.opening, await cashTotals(tx, ctx.gym.id, shift.id));
      if (available.lt(d.amount))
        throw new AppError("CASH_INSUFFICIENT", "El retiro supera el efectivo disponible.", 409);
    }
    const mov = await tx.cashMovement.create({
      data: {
        gymId: ctx.gym.id,
        cashShiftId: shift.id,
        actorId: ctx.user.id,
        type: d.type,
        amount: d.amount,
        reason: d.reason,
        requestKey: d.requestKey,
      },
    });
    await tx.auditLog.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: d.type === "INCOME" ? "CASH_INCOME" : "CASH_EXPENSE",
        entity: "CashMovement",
        entityId: mov.id,
        metadata: { amount: d.amount, reason: d.reason, shiftId: shift.id },
      },
    });
    return mov.id;
  });
}

/** Pantalla Caja: turno abierto del usuario con movimientos, devoluciones y totales, más los últimos 50 turnos (STAFF: los suyos). Una sola lectura consistente. */
export function getCashBoard(ctx: AuthContext) {
  return getDb().$transaction(
    async (tx) => {
      const shift = await tx.cashShift.findFirst({
        where: { gymId: ctx.gym.id, actorId: ctx.user.id, closedAt: null },
      });
      const movements = shift
        ? await tx.cashMovement.findMany({
            where: { gymId: ctx.gym.id, cashShiftId: shift.id },
            include: { actor: { select: { name: true } } },
            orderBy: { createdAt: "desc" },
          })
        : [];
      const refunds = shift
        ? await tx.compensation.findMany({
            where: { gymId: ctx.gym.id, cashShiftId: shift.id },
            select: {
              id: true,
              amount: true,
              reason: true,
              paymentId: true,
              salePayment: { select: { saleId: true } },
            },
            orderBy: { createdAt: "desc" },
          })
        : [];
      return {
        shift,
        refunds,
        totals: shift ? await cashTotals(tx, ctx.gym.id, shift.id) : null,
        movements,
        history: await tx.cashShift.findMany({
          where: { gymId: ctx.gym.id, ...(ctx.user.role === "STAFF" ? { actorId: ctx.user.id } : {}) },
          include: {
            actor: { select: { name: true } },
            closingCorrections: { include: { actor: { select: { name: true } } }, orderBy: { revision: "asc" } },
          },
          orderBy: { openedAt: "desc" },
          take: 50,
        }),
      };
    },
    { isolationLevel: "RepeatableRead" },
  );
}
