import "server-only";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { AuthContext } from "@/lib/auth/types";
import type { Prisma } from "@/generated/prisma/client";
import { todayGuatemala } from "@/lib/membership-rules";
import { enqueuePaidQr } from "./whatsapp-qr";
import { lockGym } from "@/lib/tenant-lock";
import { assertAdmin } from "@/lib/auth/roles";
import { cashShiftRequired, openShiftOf } from "@/lib/cash-shift";

const inputSchema = z
  .object({
    membershipId: z.string().min(1),
    method: z.enum(["CASH", "TRANSFER"]),
    reference: z.string().trim().max(120).default(""),
    requestKey: z.string().uuid(),
  })
  .refine((v) => v.method !== "TRANSFER" || v.reference.length >= 3, "Referencia requerida");
const conflict = () => new AppError("CONFLICT", "El pago o la membresía cambió. Recarga para revisar su estado.", 409);
export function validateEvidence(bytes: Uint8Array, mimeType: string) {
  const b = Buffer.from(bytes);
  if (!b.length || b.length > 2 * 1024 * 1024)
    throw new AppError("FILE_SIZE", "El comprobante debe pesar como máximo 2 MB.", 400);
  const png = b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const jpeg = b.length > 4 && b[0] === 255 && b[1] === 216 && b[2] === 255;
  if (!((mimeType === "image/png" && png) || (mimeType === "image/jpeg" && jpeg)))
    throw new AppError("FILE_TYPE", "Adjunta un comprobante PNG, JPG o WebP válido.", 400);
}
async function activate(tx: Prisma.TransactionClient, gymId: string, membershipId: string) {
  const membership = await tx.membership.findFirst({
    where: { id: membershipId, gymId, status: "PENDING", customer: { isActive: true } },
  });
  if (!membership || membership.endDate.toISOString().slice(0, 10) < todayGuatemala())
    throw new AppError(
      "INVALID_MEMBERSHIP",
      "La solicitud está cancelada, vencida o su cliente está archivado. Revisa las fechas antes de cobrar.",
      409,
    );
  const overlap = await tx.membership.findFirst({
    where: {
      gymId,
      customerId: membership.customerId,
      id: { not: membershipId },
      status: { in: ["ACTIVE", "FROZEN"] },
      startDate: { lte: membership.endDate },
      endDate: { gte: membership.startDate },
    },
  });
  if (overlap) throw conflict();
  await tx.membership.update({ where: { id_gymId: { id: membershipId, gymId } }, data: { status: "ACTIVE" } });
}
export async function recordPayment(
  ctx: AuthContext,
  input: unknown,
  evidence?: { bytes: Uint8Array; mimeType: string },
) {
  const data = inputSchema.parse(input);
  if (data.method === "TRANSFER") {
    if (!evidence) throw new AppError("EVIDENCE_REQUIRED", "Adjunta el comprobante de transferencia.", 400);
    validateEvidence(evidence.bytes, evidence.mimeType);
  }
  return getDb().$transaction(async (tx) => {
    await lockGym(tx, ctx.gym.id);
    const existing = await tx.payment.findUnique({ where: { requestKey: data.requestKey } });
    if (existing) {
      if (
        existing.gymId !== ctx.gym.id ||
        existing.membershipId !== data.membershipId ||
        existing.method !== data.method ||
        existing.recordedById !== ctx.user.id ||
        existing.reference !== (data.reference || null)
      )
        throw conflict();
      return existing.id;
    }
    const membership = await tx.membership.findFirst({
      where: { id: data.membershipId, gymId: ctx.gym.id, status: "PENDING", customer: { isActive: true } },
    });
    if (!membership || membership.endDate.toISOString().slice(0, 10) < todayGuatemala()) throw conflict();
    if (
      await tx.payment.findFirst({
        where: { gymId: ctx.gym.id, membershipId: membership.id, status: { in: ["PENDING", "CONFIRMED"] } },
      })
    )
      throw new AppError("DUPLICATE_PAYMENT", "Esta membresía ya tiene un pago confirmado o pendiente.", 409);
    const cash = data.method === "CASH";
    const shift = cash ? await openShiftOf(tx, ctx.gym.id, ctx.user.id) : null;
    if (cash && !shift) throw cashShiftRequired();
    if (cash) await activate(tx, ctx.gym.id, membership.id);
    const payment = await tx.payment.create({
      data: {
        gymId: ctx.gym.id,
        membershipId: membership.id,
        amount: membership.appliedPrice,
        cashShiftId: shift?.id,
        method: data.method,
        reference: data.reference || null,
        requestKey: data.requestKey,
        recordedById: ctx.user.id,
        status: cash ? "CONFIRMED" : "PENDING",
        decidedById: cash ? ctx.user.id : null,
        decidedAt: cash ? new Date() : null,
      },
    });
    if (data.method === "TRANSFER" && evidence)
      await tx.paymentEvidence.create({
        data: {
          gymId: ctx.gym.id,
          paymentId: payment.id,
          bytes: new Uint8Array(evidence.bytes),
          mimeType: evidence.mimeType,
        },
      });
    if (cash) await enqueuePaidQr(tx, ctx, membership.id);
    await tx.auditLog.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: cash ? "PAYMENT_CONFIRMED" : "TRANSFER_PENDING",
        entity: "Payment",
        entityId: payment.id,
        metadata: { amount: payment.amount.toFixed(2), method: payment.method },
      },
    });
    return payment.id;
  });
}
export async function decidePayment(ctx: AuthContext, input: unknown) {
  assertAdmin(ctx, "Solo ADMIN puede aprobar o rechazar transferencias.");
  const data = z
    .object({
      id: z.string().min(1),
      decision: z.enum(["CONFIRMED", "REJECTED"]),
      reason: z.string().trim().max(500).default(""),
    })
    .refine((v) => v.decision !== "REJECTED" || v.reason.length >= 10, "Explica el rechazo con al menos 10 caracteres")
    .parse(input);
  return getDb().$transaction(async (tx) => {
    await lockGym(tx, ctx.gym.id);
    const payment = await tx.payment.findFirst({ where: { id: data.id, gymId: ctx.gym.id, method: "TRANSFER" } });
    if (!payment) throw conflict();
    if (payment.status === data.decision) return payment.id;
    if (payment.status !== "PENDING") throw conflict();
    if (data.decision === "CONFIRMED") await activate(tx, ctx.gym.id, payment.membershipId);
    await tx.payment.update({
      where: { id_gymId: { id: payment.id, gymId: ctx.gym.id } },
      data: {
        status: data.decision,
        decidedById: ctx.user.id,
        decidedAt: new Date(),
        rejectionReason: data.decision === "REJECTED" ? data.reason : null,
      },
    });
    if (data.decision === "CONFIRMED") await enqueuePaidQr(tx, ctx, payment.membershipId);
    await tx.auditLog.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: `PAYMENT_${data.decision}`,
        entity: "Payment",
        entityId: payment.id,
        metadata: { reason: data.reason, amount: payment.amount.toFixed(2) },
      },
    });
    return payment.id;
  });
}
