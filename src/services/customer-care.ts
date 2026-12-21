import "server-only";
import { z } from "zod";
import { getDb } from "@/lib/db";
import type { AuthContext } from "@/lib/auth/types";
import { AppError } from "@/lib/errors";
import { todayGuatemala } from "@/lib/membership-rules";
import { validateEvidence } from "./payments";
import { lockGym } from "@/lib/tenant-lock";
import { assertAdmin } from "@/lib/auth/roles";

const conflict = () => new AppError("CONFLICT", "El registro cambió o no está disponible. Recarga la página.", 409);
export async function changeMembershipState(ctx: AuthContext, input: unknown) {
  assertAdmin(ctx, "Solo ADMIN puede congelar o reanudar.");
  const d = z
    .object({
      id: z.string().min(1),
      version: z.coerce.number().int().min(0),
      operation: z.enum(["FREEZE", "RESUME"]),
      reason: z.string().trim().min(10).max(500),
      requestKey: z.string().uuid(),
    })
    .parse(input);
  return getDb().$transaction(async (tx) => {
    await lockGym(tx, ctx.gym.id);
    const old = await tx.membershipStateEvent.findUnique({ where: { requestKey: d.requestKey } });
    if (old) {
      if (
        old.gymId !== ctx.gym.id ||
        old.membershipId !== d.id ||
        old.actorId !== ctx.user.id ||
        old.operation !== d.operation ||
        old.reason !== d.reason ||
        old.revision !== d.version + 1
      )
        throw conflict();
      return (await tx.membership.findUniqueOrThrow({ where: { id_gymId: { id: d.id, gymId: ctx.gym.id } } }))
        .customerId;
    }
    const m = await tx.membership.findFirst({
      where: { id: d.id, gymId: ctx.gym.id, stateVersion: d.version, customer: { isActive: true } },
      include: { payments: { where: { status: "CONFIRMED" }, select: { id: true } } },
    });
    const today = new Date(todayGuatemala());
    if (
      !m ||
      !m.payments.length ||
      m.status !== (d.operation === "FREEZE" ? "ACTIVE" : "FROZEN") ||
      (d.operation === "FREEZE" && (m.startDate > today || m.endDate < today))
    )
      throw conflict();
    const status = d.operation === "FREEZE" ? "FROZEN" : m.endDate < today ? "EXPIRED" : "ACTIVE";
    await tx.membership.update({
      where: { id_gymId: { id: m.id, gymId: ctx.gym.id } },
      data: { status, stateVersion: { increment: 1 } },
    });
    await tx.membershipStateEvent.create({
      data: {
        gymId: ctx.gym.id,
        membershipId: m.id,
        actorId: ctx.user.id,
        requestKey: d.requestKey,
        revision: d.version + 1,
        operation: d.operation,
        reason: d.reason,
      },
    });
    await tx.auditLog.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: `MEMBERSHIP_${d.operation}`,
        entity: "Membership",
        entityId: m.id,
        metadata: { from: m.status, to: status, reason: d.reason, datesUnchanged: true },
      },
    });
    return m.customerId;
  });
}

export async function saveCustomerPhoto(
  ctx: AuthContext,
  input: unknown,
  file?: { bytes: Uint8Array; mimeType: string },
) {
  const d = z
    .object({ id: z.string().min(1), version: z.coerce.number().int().min(1), remove: z.boolean().default(false) })
    .parse(input);
  if (!d.remove) {
    if (!file) throw new AppError("PHOTO", "Selecciona una foto PNG, JPG o WebP de hasta 2 MB.", 400);
    validateEvidence(file.bytes, file.mimeType);
  }
  return getDb().$transaction(async (tx) => {
    await lockGym(tx, ctx.gym.id);
    const updated = await tx.customer.updateMany({
      where: { id: d.id, gymId: ctx.gym.id, version: d.version, isActive: true },
      data: { version: { increment: 1 } },
    });
    if (!updated.count) throw conflict();
    if (d.remove) await tx.customerPhoto.deleteMany({ where: { customerId: d.id, gymId: ctx.gym.id } });
    else
      await tx.customerPhoto.upsert({
        where: { customerId: d.id },
        create: { customerId: d.id, gymId: ctx.gym.id, bytes: new Uint8Array(file!.bytes), mimeType: file!.mimeType },
        update: { bytes: new Uint8Array(file!.bytes), mimeType: file!.mimeType },
      });
    await tx.auditLog.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: d.remove ? "CUSTOMER_PHOTO_REMOVED" : "CUSTOMER_PHOTO_SAVED",
        entity: "Customer",
        entityId: d.id,
      },
    });
    return d.id;
  });
}
