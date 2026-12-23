import "server-only";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { AuthContext } from "@/lib/auth/types";
import { whatsappNumber, whatsappLink } from "@/lib/whatsapp";
import { lockGym } from "@/lib/tenant-lock";
import { assertAdmin } from "@/lib/auth/roles";
const conflict = () =>
  new AppError("MESSAGE_UNAVAILABLE", "Revisa el consentimiento, número y estado del cliente o mensaje.", 409);
const phone = z
  .string()
  .max(20)
  .transform((v, ctx) => {
    if (!v.trim()) return "";
    try {
      return whatsappNumber(v);
    } catch {
      ctx.addIssue({ code: "custom", message: "Número inválido" });
      return z.NEVER;
    }
  });
export async function saveContacts(ctx: AuthContext, input: unknown) {
  assertAdmin(ctx, "Solo ADMIN configura contactos.");
  const d = z
    .object({ whatsapp: phone, adminWhatsapp: phone, version: z.coerce.number().int().positive() })
    .parse(input);
  await getDb().$transaction(async (tx) => {
    const result = await tx.gym.updateMany({
      where: { id: ctx.gym.id, contactVersion: d.version },
      data: { whatsapp: d.whatsapp, adminWhatsapp: d.adminWhatsapp, contactVersion: { increment: 1 } },
    });
    if (!result.count) throw conflict();
    await tx.auditLog.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: "CONTACTS_UPDATED",
        entity: "Gym",
        entityId: ctx.gym.id,
      },
    });
  });
}
export async function prepareMessage(ctx: AuthContext, input: unknown) {
  const d = z
    .object({ customerId: z.string().min(1), body: z.string().trim().min(1).max(1000), requestKey: z.string().uuid() })
    .parse(input);
  return getDb().$transaction(async (tx) => {
    await lockGym(tx, ctx.gym.id);
    const c = await tx.customer.findFirst({
      where: { id: d.customerId, gymId: ctx.gym.id, isActive: true, communicationConsent: true },
    });
    if (!c || !c.whatsapp) throw conflict();
    let recipient;
    try {
      recipient = whatsappNumber(c.whatsapp);
    } catch {
      throw conflict();
    }
    const old = await tx.assistedMessage.findUnique({ where: { requestKey: d.requestKey, gymId: ctx.gym.id } });
    if (old) {
      if (
        old.gymId !== ctx.gym.id ||
        old.actorId !== ctx.user.id ||
        old.customerId !== c.id ||
        old.body !== d.body ||
        old.phone !== recipient
      )
        throw conflict();
      return old.id;
    }
    const m = await tx.assistedMessage.create({
      data: { ...d, gymId: ctx.gym.id, actorId: ctx.user.id, phone: recipient },
    });
    await tx.auditLog.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: "MESSAGE_PREPARED",
        entity: "AssistedMessage",
        entityId: m.id,
      },
    });
    return m.id;
  });
}
export async function messageLink(ctx: AuthContext, id: string) {
  const m = await getDb().assistedMessage.findFirst({
    where: { id, gymId: ctx.gym.id, ...(ctx.user.role === "STAFF" ? { actorId: ctx.user.id } : {}) },
    include: { customer: true },
  });
  if (!m || m.status !== "PREPARED" || !m.customer.isActive || !m.customer.communicationConsent) throw conflict();
  try {
    if (whatsappNumber(m.customer.whatsapp) !== m.phone) throw conflict();
    return whatsappLink(m.phone, m.body);
  } catch {
    throw conflict();
  }
}
export async function updateMessage(ctx: AuthContext, input: unknown) {
  const d = z
    .object({ id: z.string().min(1), status: z.enum(["MANUAL_REPORTED", "CANCELLED"]), acknowledged: z.literal(true) })
    .parse(input);
  await getDb().$transaction(async (tx) => {
    await lockGym(tx, ctx.gym.id);
    const m = await tx.assistedMessage.findFirst({
      where: { id: d.id, gymId: ctx.gym.id, ...(ctx.user.role === "STAFF" ? { actorId: ctx.user.id } : {}) },
    });
    if (!m) throw conflict();
    if (m.status === d.status) return;
    if (m.status !== "PREPARED") throw conflict();
    await tx.assistedMessage.update({
      where: { id: m.id, gymId: ctx.gym.id },
      data: { status: d.status, reportedAt: new Date() },
    });
    await tx.auditLog.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: `MESSAGE_${d.status}`,
        entity: "AssistedMessage",
        entityId: m.id,
      },
    });
  });
  return d.id;
}

/** Últimos 100 mensajes asistidos; STAFF ve solo los que preparó. */
export function listAssistedMessages(ctx: AuthContext) {
  return getDb().assistedMessage.findMany({
    where: { gymId: ctx.gym.id, ...(ctx.user.role === "STAFF" ? { actorId: ctx.user.id } : {}) },
    include: { customer: { select: { firstName: true, lastName: true } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
}

/** Un mensaje asistido del gimnasio; STAFF solo abre los que preparó. */
export function getAssistedMessage(ctx: AuthContext, id: string) {
  return getDb().assistedMessage.findFirst({
    where: { id, gymId: ctx.gym.id, ...(ctx.user.role === "STAFF" ? { actorId: ctx.user.id } : {}) },
    include: { customer: { select: { firstName: true, lastName: true } } },
  });
}
