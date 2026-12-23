import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { AuthContext } from "@/lib/auth/types";
import { cashTotals, expectedCash } from "@/services/cash";
import { lockGym } from "@/lib/tenant-lock";
import { assertAdmin } from "@/lib/auth/roles";

const inputSchema = z.object({
  source: z.enum(["MEMBERSHIP", "SALE"]),
  sourceId: z.string().min(1),
  kind: z.enum(["VOID", "REFUND"]),
  amount: z
    .string()
    .regex(/^\d{1,10}(\.\d{1,2})?$/)
    .transform((v) => new Prisma.Decimal(v).toFixed(2)),
  revision: z.coerce.number().int().min(0),
  requestKey: z.string().uuid(),
  reason: z.string().trim().min(10).max(500),
  reference: z.string().trim().max(120).default(""),
  acknowledged: z.literal(true),
  restock: z.boolean().default(false),
  items: z
    .array(z.object({ saleItemId: z.string().min(1), quantity: z.coerce.number().int().min(1).max(10000) }))
    .max(50)
    .default([]),
});
const conflict = () =>
  new AppError(
    "COMPENSATION_CONFLICT",
    "El cobro ya fue compensado o cambió. Recarga y revisa el saldo y las unidades.",
    409,
  );

export async function compensatePayment(ctx: AuthContext, input: unknown) {
  assertAdmin(ctx, "Solo ADMIN puede anular o devolver cobros.");
  const d = inputSchema.parse(input);
  d.items.sort((a, b) => a.saleItemId.localeCompare(b.saleItemId));
  if (new Set(d.items.map((i) => i.saleItemId)).size !== d.items.length) throw conflict();
  const { requestKey, ...payload } = d;
  const fingerprint = createHash("sha256").update(JSON.stringify(payload)).digest("hex");
  return getDb().$transaction(async (tx) => {
    // Same lock as receipts, access, stock, withdrawals and closing shifts.
    await lockGym(tx, ctx.gym.id);
    const old = await tx.compensation.findUnique({ where: { requestKey } });
    if (old) {
      if (old.gymId !== ctx.gym.id || old.actorId !== ctx.user.id || old.fingerprint !== fingerprint) throw conflict();
      return old.id;
    }
    const payment =
      d.source === "MEMBERSHIP"
        ? await tx.payment.findFirst({ where: { id: d.sourceId, gymId: ctx.gym.id }, include: { compensations: true } })
        : null;
    const salePayment =
      d.source === "SALE"
        ? await tx.salePayment.findFirst({
            where: { id: d.sourceId, gymId: ctx.gym.id },
            include: { compensations: { include: { items: true } }, sale: { include: { items: true } } },
          })
        : null;
    const original = payment ?? salePayment;
    if (!original || original.status !== "CONFIRMED") throw conflict();
    const prior = original.compensations;
    if (prior.length !== d.revision || prior.some((c) => c.kind === "VOID")) throw conflict();
    const refunded = prior.reduce((sum, c) => sum.plus(c.amount), new Prisma.Decimal(0));
    const amount = new Prisma.Decimal(d.amount);
    if (d.kind === "VOID" ? prior.length > 0 || !amount.equals(original.amount) : amount.lte(0)) throw conflict();
    if (refunded.plus(amount).gt(original.amount))
      throw new AppError("REFUND_LIMIT", "El reintegro supera el importe pendiente de devolver.", 409);
    if (payment && (d.items.length || d.restock)) throw conflict();
    if (d.kind === "VOID" && d.items.length) throw conflict();
    if (salePayment && d.kind === "VOID" && !d.restock)
      throw new AppError(
        "RESTOCK_REQUIRED",
        "La anulación exige recuperar todas las unidades vendibles. Para otros casos usa devolución.",
        400,
      );
    const lines = salePayment
      ? (d.kind === "VOID"
          ? salePayment.sale.items.map((i) => ({ saleItemId: i.id, quantity: i.quantity }))
          : d.items
        ).map((i) => {
          const sold = salePayment.sale.items.find((s) => s.id === i.saleItemId);
          const returned = salePayment.compensations
            .flatMap((c) => c.items)
            .filter((r) => r.saleItemId === i.saleItemId)
            .reduce((sum, r) => sum + r.quantity, 0);
          if (!sold || returned + i.quantity > sold.quantity) throw conflict();
          return { ...i, sold };
        })
      : [];
    if (
      salePayment &&
      (!lines.length ||
        !lines.reduce((sum, i) => sum.plus(i.sold.price.mul(i.quantity)), new Prisma.Decimal(0)).equals(amount))
    )
      throw new AppError("REFUND_ITEMS", "El importe debe coincidir con las unidades y sus precios originales.", 400);
    if (original.method === "TRANSFER" && d.reference.length < 3)
      throw new AppError("REFERENCE_REQUIRED", "Indica la referencia del reintegro bancario realizado.", 400);
    const shift =
      original.method === "CASH" && amount.gt(0)
        ? await tx.cashShift.findFirst({ where: { gymId: ctx.gym.id, actorId: ctx.user.id, closedAt: null } })
        : null;
    if (original.method === "CASH" && amount.gt(0)) {
      if (!shift)
        throw new AppError("SHIFT_REQUIRED", "Abre tu turno ADMIN para registrar la salida de efectivo.", 409);
      if (expectedCash(shift.opening, await cashTotals(tx, ctx.gym.id, shift.id)).lt(amount))
        throw new AppError("CASH_INSUFFICIENT", "El reintegro supera el efectivo disponible en tu turno.", 409);
    }
    const entry = await tx.compensation.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        paymentId: payment?.id,
        salePaymentId: salePayment?.id,
        cashShiftId: shift?.id,
        kind: d.kind,
        amount,
        method: original.method,
        reason: d.reason,
        reference: d.reference || null,
        requestKey,
        fingerprint,
        revision: d.revision,
        items: { create: lines.map((i) => ({ saleItemId: i.saleItemId, quantity: i.quantity, restock: d.restock })) },
      },
    });
    for (const line of lines)
      if (d.restock) {
        const product = await tx.product.findFirst({ where: { id: line.sold.productId, gymId: ctx.gym.id } });
        if (!product || product.stock + line.quantity > 1000000)
          throw new AppError("STOCK_LIMIT", "La devolución excede el límite de existencias.", 409);
        await tx.product.update({
          where: { id_gymId: { id: product.id, gymId: ctx.gym.id } },
          data: { stock: { increment: line.quantity }, version: { increment: 1 } },
        });
        await tx.inventoryMovement.create({
          data: {
            gymId: ctx.gym.id,
            actorId: ctx.user.id,
            productId: product.id,
            saleId: salePayment!.saleId,
            compensationId: entry.id,
            delta: line.quantity,
            reason: d.reason,
            requestKey: randomUUID(),
          },
        });
      }
    // A partial commercial concession keeps the contracted dates and access.
    // A complete reintegration ends access without deleting attendance or history.
    if (payment && refunded.plus(amount).equals(payment.amount))
      await tx.membership.update({
        where: { id_gymId: { id: payment.membershipId, gymId: ctx.gym.id } },
        data: { status: "CANCELLED" },
      });
    await tx.auditLog.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: d.kind === "VOID" ? "PAYMENT_VOIDED" : "PAYMENT_REFUNDED",
        entity: "Compensation",
        entityId: entry.id,
        metadata: {
          source: d.source,
          sourceId: original.id,
          amount: amount.toFixed(2),
          reason: d.reason,
          restock: d.restock,
          cashShiftId: shift?.id ?? null,
        },
      },
    });
    return entry.id;
  });
}

/** A qué cobro o venta pertenece una compensación, para volver a su detalle después de guardarla. */
export function getCompensationTarget(ctx: AuthContext, compensationId: string) {
  return getDb().compensation.findFirstOrThrow({
    where: { id: compensationId, gymId: ctx.gym.id },
    select: { paymentId: true, salePayment: { select: { saleId: true } } },
  });
}

/**
 * Cobro o venta confirmada y sus compensaciones previas, para el panel de devoluciones. STAFF solo ve lo que registró.
 * Devuelve null si el origen no existe en este gimnasio o no está confirmado.
 */
export async function getCompensationContext(ctx: AuthContext, source: "MEMBERSHIP" | "SALE", sourceId: string) {
  const payment =
    source === "MEMBERSHIP"
      ? await getDb().payment.findFirst({
          where: {
            id: sourceId,
            gymId: ctx.gym.id,
            ...(ctx.user.role === "STAFF" ? { recordedById: ctx.user.id } : {}),
          },
          select: { amount: true, status: true, method: true },
        })
      : null;
  const sale =
    source === "SALE"
      ? await getDb().salePayment.findFirst({
          where: {
            id: sourceId,
            gymId: ctx.gym.id,
            ...(ctx.user.role === "STAFF" ? { sale: { actorId: ctx.user.id } } : {}),
          },
          select: {
            amount: true,
            status: true,
            method: true,
            sale: { select: { items: { select: { id: true, name: true, price: true, quantity: true } } } },
          },
        })
      : null;
  const original = payment ?? sale;
  if (!original || original.status !== "CONFIRMED") return null;
  const entries = await getDb().compensation.findMany({
    where: { gymId: ctx.gym.id, ...(payment ? { paymentId: sourceId } : { salePaymentId: sourceId }) },
    include: { actor: { select: { name: true } }, items: { include: { saleItem: { select: { name: true } } } } },
    orderBy: { revision: "asc" },
  });
  return { payment, sale, original, entries };
}
