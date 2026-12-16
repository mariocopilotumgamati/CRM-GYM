import "server-only";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { AuthContext } from "@/lib/auth/types";
import { reportRange } from "@/services/reports";
import { todayGuatemala } from "@/lib/membership-rules";
import { lockGym } from "@/lib/tenant-lock";
import { assertAdmin } from "@/lib/auth/roles";

function admin(ctx: AuthContext) {
  assertAdmin(ctx, "Solo ADMIN puede corregir cierres y consultar su reporte.");
}
const conflict = () =>
  new AppError("CLOSING_CONFLICT", "El cierre no está disponible o ya tiene otra corrección. Recarga Caja.", 409);

export async function correctCashClosing(ctx: AuthContext, input: unknown) {
  admin(ctx);
  const d = z
    .object({
      cashShiftId: z.string().min(1),
      revision: z.coerce.number().int().min(0),
      requestKey: z.string().uuid(),
      counted: z.string().regex(/^\d{1,10}(\.\d{1,2})?$/),
      reason: z.string().trim().min(10).max(500),
    })
    .parse(input);
  return getDb().$transaction(async (tx) => {
    await lockGym(tx, ctx.gym.id);
    const old = await tx.cashClosingCorrection.findUnique({ where: { requestKey: d.requestKey } });
    if (old) {
      if (
        old.gymId !== ctx.gym.id ||
        old.actorId !== ctx.user.id ||
        old.cashShiftId !== d.cashShiftId ||
        old.revision !== d.revision + 1 ||
        !old.counted.equals(d.counted) ||
        old.reason !== d.reason
      )
        throw conflict();
      return old.id;
    }
    const shift = await tx.cashShift.findFirst({
      where: { id: d.cashShiftId, gymId: ctx.gym.id, closedAt: { not: null } },
      include: { closingCorrections: { orderBy: { revision: "desc" }, take: 1 } },
    });
    if (!shift || !shift.expected || !shift.counted || !shift.difference) throw conflict();
    const previous = shift.closingCorrections[0];
    if ((previous?.revision ?? 0) !== d.revision) throw conflict();
    const previousCounted = previous?.counted ?? shift.counted;
    if (previousCounted.equals(d.counted))
      throw new AppError("NO_CHANGE", "El contado corregido debe ser distinto del vigente.", 400);
    const difference = new Prisma.Decimal(d.counted).minus(shift.expected);
    const correction = await tx.cashClosingCorrection.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        cashShiftId: shift.id,
        requestKey: d.requestKey,
        revision: d.revision + 1,
        expected: shift.expected,
        previousCounted,
        previousDifference: previous?.difference ?? shift.difference,
        counted: d.counted,
        difference,
        reason: d.reason,
      },
    });
    await tx.auditLog.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: "CASH_CLOSING_CORRECTED",
        entity: "CashClosingCorrection",
        entityId: correction.id,
        metadata: {
          cashShiftId: shift.id,
          revision: correction.revision,
          originalClosedAt: shift.closedAt!.toISOString(),
          expected: shift.expected.toFixed(2),
          previousCounted: previousCounted.toFixed(2),
          counted: correction.counted.toFixed(2),
          previousDifference: correction.previousDifference.toFixed(2),
          difference: difference.toFixed(2),
          reason: d.reason,
        },
      },
    });
    return correction.id;
  });
}

export async function getCashClosingReport(ctx: AuthContext, from = todayGuatemala(), to = from, input?: unknown) {
  admin(ctx);
  const parsed = z
    .object({
      employee: z.string().max(100).default(""),
      q: z.string().max(100).default(""),
      page: z.number().int().min(1).default(1),
      size: z.number().int().min(1).max(500).default(25),
    })
    .safeParse(input ?? {});
  if (!parsed.success) throw new AppError("FILTERS", "Filtros de cierres inválidos.", 400);
  const f = parsed.data;
  const rows = await getDb().cashShift.findMany({
    where: {
      gymId: ctx.gym.id,
      closedAt: reportRange(from, to),
      ...(f.employee ? { actorId: f.employee } : {}),
      ...(f.q
        ? {
            OR: [
              { id: { contains: f.q, mode: "insensitive" } },
              { actor: { name: { contains: f.q, mode: "insensitive" } } },
            ],
          }
        : {}),
    },
    ...(input === undefined ? {} : { skip: (f.page - 1) * f.size, take: f.size }),
    include: {
      actor: { select: { name: true } },
      closingCorrections: { orderBy: { revision: "desc" }, take: 1, include: { actor: { select: { name: true } } } },
    },
    orderBy: [{ closedAt: "desc" }, { id: "asc" }],
  });
  // Current effective correction for closures in the selected period, not a historical as-of projection.
  return rows.map((s) => {
    const c = s.closingCorrections[0];
    return {
      id: s.id,
      employee: s.actor.name,
      closedAt: s.closedAt!,
      expected: s.expected!.toFixed(2),
      originalCounted: s.counted!.toFixed(2),
      originalDifference: s.difference!.toFixed(2),
      originalNote: s.note ?? "",
      counted: (c?.counted ?? s.counted!).toFixed(2),
      difference: (c?.difference ?? s.difference!).toFixed(2),
      revision: c?.revision ?? 0,
      correctionId: c?.id ?? null,
      correctedAt: c?.createdAt ?? null,
      correctedBy: c?.actor.name ?? null,
      reason: c?.reason ?? null,
    };
  });
}
