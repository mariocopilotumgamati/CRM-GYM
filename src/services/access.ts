import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { getDb } from "@/lib/db";
import type { AuthContext } from "@/lib/auth/types";
import { AppError } from "@/lib/errors";
import { accessInput, cardPayload, qrPayload, type AccessResult } from "@/lib/access";
import { effectiveStatus, todayGuatemala } from "@/lib/membership-rules";
import { z } from "zod";
import { lockCheckIn, lockGym } from "@/lib/tenant-lock";
import { Prisma } from "@/generated/prisma/client";

const cardCredentialInput = z.object({
  customerId: z.string().min(1),
  version: z.coerce.number().int().min(0),
  operation: z.enum(["ISSUE", "ROTATE", "REVOKE"]),
});

function hashCardCredential(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export async function changeQr(
  ctx: AuthContext,
  customerId: string,
  version: number,
  operation: "ISSUE" | "ROTATE" | "REVOKE",
) {
  if (operation !== "ISSUE" && ctx.user.role !== "ADMIN")
    throw new AppError("FORBIDDEN", "Solo ADMIN puede rotar o revocar un QR.", 403);
  return getDb().$transaction(async (tx) => {
    await lockGym(tx, ctx.gym.id);
    const customer = await tx.customer.findFirst({
      where: { id: customerId, gymId: ctx.gym.id, isActive: true, qrVersion: version },
    });
    if (!customer || (operation === "ISSUE" && customer.qrToken) || (operation === "REVOKE" && !customer.qrToken))
      throw new AppError("CONFLICT", "El QR cambió o el cliente no está disponible. Recarga la página.", 409);
    // A revoked code must be reissued by ADMIN, never by a STAFF issue request.
    if (operation === "ISSUE" && version > 0 && ctx.user.role !== "ADMIN")
      throw new AppError("FORBIDDEN", "Solicita al administrador un nuevo QR.", 403);
    await tx.customer.update({
      where: { id_gymId: { id: customerId, gymId: ctx.gym.id } },
      data: {
        qrToken: operation === "REVOKE" ? null : randomBytes(32).toString("base64url"),
        qrVersion: { increment: 1 },
      },
    });
    await tx.auditLog.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: `QR_${operation}`,
        entity: "Customer",
        entityId: customerId,
      },
    });
  });
}

export async function changeCardCredential(ctx: AuthContext, input: unknown) {
  const data = cardCredentialInput.parse(input);
  if (data.operation !== "ISSUE" && ctx.user.role !== "ADMIN")
    throw new AppError("FORBIDDEN", "Solo ADMIN puede rotar o revocar una tarjeta.", 403);
  return getDb().$transaction(async (tx) => {
    await lockGym(tx, ctx.gym.id);
    const customer = await tx.customer.findFirst({
      where: { id: data.customerId, gymId: ctx.gym.id, isActive: true, cardVersion: data.version },
    });
    if (
      !customer ||
      (data.operation === "ISSUE" && customer.cardTokenHash) ||
      (data.operation === "REVOKE" && !customer.cardTokenHash)
    ) {
      throw new AppError("CONFLICT", "La tarjeta cambió o el cliente no está disponible. Recarga la página.", 409);
    }
    if (data.operation === "ISSUE" && data.version > 0 && ctx.user.role !== "ADMIN") {
      throw new AppError("FORBIDDEN", "Solicita al administrador una nueva tarjeta.", 403);
    }

    const credential = data.operation === "REVOKE" ? undefined : `MGC1:${randomBytes(32).toString("base64url")}`;
    const version = data.version + 1;
    await tx.customer.update({
      where: { id_gymId: { id: data.customerId, gymId: ctx.gym.id } },
      data: { cardTokenHash: credential ? hashCardCredential(credential) : null, cardVersion: version },
    });
    await tx.auditLog.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: `CARD_${data.operation}`,
        entity: "Customer",
        entityId: data.customerId,
      },
    });
    return { customerId: data.customerId, version, credential };
  });
}

export async function registerAccess(ctx: AuthContext, input: unknown): Promise<AccessResult> {
  const data = accessInput.parse(input);
  if (data.override && ctx.user.role !== "ADMIN")
    throw new AppError("FORBIDDEN", "Solo ADMIN puede autorizar una excepción.", 403);
  const token = data.source === "QR" ? qrPayload.parse(data.value).slice(4) : undefined;
  const cardHash = data.source === "CARD" ? hashCardCredential(cardPayload.parse(data.value)) : undefined;
  return getDb().$transaction(async (tx) => {
    // Candados del socio, no del gimnasio: ver lockCheckIn.
    const match =
      data.source === "QR"
        ? Prisma.sql`"qrToken" = ${token}`
        : data.source === "CARD"
          ? Prisma.sql`"cardTokenHash" = ${cardHash}`
          : Prisma.sql`code = ${data.value.toUpperCase()}`;
    const customerId = await lockCheckIn(tx, ctx.gym.id, data.requestKey, match);
    const customer = customerId
      ? await tx.customer.findFirst({
          include: { photo: { select: { customerId: true } } },
          where: { id: customerId, gymId: ctx.gym.id },
        })
      : null;
    if (!customer)
      throw new AppError("INVALID_ACCESS", "Código inválido, revocado o cliente no disponible en este gimnasio.", 404);
    const today = new Date(`${todayGuatemala()}T00:00:00Z`);
    const active = await tx.membership.findFirst({
      where: {
        gymId: ctx.gym.id,
        customerId: customer.id,
        status: "ACTIVE",
        startDate: { lte: today },
        endDate: { gte: today },
      },
      orderBy: { endDate: "desc" },
    });
    const membership =
      active ??
      (await tx.membership.findFirst({
        where: { gymId: ctx.gym.id, customerId: customer.id },
        orderBy: [{ endDate: "desc" }, { createdAt: "desc" }],
      }));
    const result: AccessResult = {
      allowed: false,
      duplicate: false,
      message: "Sin membresía activa. No se registró una visita autorizada.",
      customer: {
        id: customer.id,
        code: customer.code,
        name: `${customer.firstName} ${customer.lastName}`,
        hasPhoto: !!customer.photo,
      },
      membership: membership
        ? {
            status: effectiveStatus(membership.status, membership.endDate),
            startDate: membership.startDate.toISOString().slice(0, 10),
            endDate: membership.endDate.toISOString().slice(0, 10),
            daysRemaining: Math.max(0, Math.floor((membership.endDate.getTime() - today.getTime()) / 86400000) + 1),
          }
        : null,
      attendanceId: null,
      recordedAt: null,
    };
    const prior = await tx.attendance.findUnique({ where: { requestKey: data.requestKey } });
    if (
      prior &&
      (prior.gymId !== ctx.gym.id ||
        prior.customerId !== customer.id ||
        prior.source !== data.source ||
        prior.actorId !== ctx.user.id)
    )
      throw new AppError("CONFLICT", "La solicitud ya corresponde a otra operación.", 409);
    if (!active && !data.override && !prior) {
      await tx.auditLog.create({
        data: {
          gymId: ctx.gym.id,
          actorId: ctx.user.id,
          action: "ACCESS_DENIED",
          entity: "Customer",
          entityId: customer.id,
          metadata: { status: result.membership?.status ?? "NONE" },
        },
      });
      return result;
    }
    const recent =
      prior ??
      (await tx.attendance.findFirst({
        where: { gymId: ctx.gym.id, customerId: customer.id, createdAt: { gt: new Date(Date.now() - 60000) } },
        orderBy: { createdAt: "desc" },
      }));
    if (recent)
      return {
        ...result,
        allowed: true,
        duplicate: true,
        message: "Visita ya registrada. No se creó un duplicado.",
        attendanceId: recent.id,
        recordedAt: recent.createdAt.toISOString(),
      };
    const attendance = await tx.attendance.create({
      data: {
        gymId: ctx.gym.id,
        customerId: customer.id,
        membershipId: active?.id ?? null,
        actorId: ctx.user.id,
        requestKey: data.requestKey,
        source: data.source,
        isException: !active,
        reason: !active ? data.reason : null,
      },
    });
    await tx.auditLog.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: active ? "ACCESS_GRANTED" : "ACCESS_EXCEPTION",
        entity: "Attendance",
        entityId: attendance.id,
        metadata: active ? undefined : { reason: data.reason },
      },
    });
    return {
      ...result,
      allowed: true,
      message: active ? "Acceso autorizado y visita guardada." : "Excepción autorizada y auditada. Visita guardada.",
      attendanceId: attendance.id,
      recordedAt: attendance.createdAt.toISOString(),
    };
  });
}

/** Ingresos de hoy y últimas 20 visitas para la pantalla Entrada; STAFF ve solo las que registró. */
export async function getAccessOverview(ctx: AuthContext) {
  const db = getDb();
  const own = ctx.user.role === "STAFF" ? { actorId: ctx.user.id } : {};
  const dayStart = new Date(`${todayGuatemala()}T00:00:00-06:00`);
  const [todayCount, visits] = await Promise.all([
    db.attendance.count({ where: { gymId: ctx.gym.id, createdAt: { gte: dayStart }, ...own } }),
    db.attendance.findMany({
      where: { gymId: ctx.gym.id, ...own },
      include: { customer: { select: { firstName: true, lastName: true } }, actor: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
  ]);
  return { todayCount, visits };
}
