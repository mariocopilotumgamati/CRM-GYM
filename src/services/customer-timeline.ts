import "server-only";
import { z } from "zod";
import { getDb } from "@/lib/db";
import type { AuthContext } from "@/lib/auth/types";
import { AppError } from "@/lib/errors";
import type { TimelineEvent } from "@/lib/timeline";

/** Actividad del socio, solo lectura. STAFF ve sus propios cobros y mensajes, igual que en la ficha. */
export async function customerTimeline(ctx: AuthContext, customerId: unknown): Promise<TimelineEvent[]> {
  const id = z.string().min(1).max(60).parse(customerId);
  const db = getDb();
  const gymId = ctx.gym.id;
  const customer = await db.customer.findFirst({ where: { id, gymId }, select: { createdAt: true } });
  if (!customer) throw new AppError("NOT_FOUND", "Cliente no encontrado.", 404);
  const own = ctx.user.role === "STAFF";
  const [memberships, payments, messages, states, visits] = await Promise.all([
    db.membership.findMany({
      where: { gymId, customerId: id },
      select: { id: true, planName: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
    db.payment.findMany({
      where: { gymId, membership: { customerId: id }, ...(own ? { recordedById: ctx.user.id } : {}) },
      select: { id: true, amount: true, status: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
    db.assistedMessage.findMany({
      where: { gymId, customerId: id, status: { not: "CANCELLED" }, ...(own ? { actorId: ctx.user.id } : {}) },
      select: { id: true, status: true, createdAt: true, reportedAt: true },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
    db.membershipStateEvent.findMany({
      where: { gymId, membership: { customerId: id } },
      select: { id: true, operation: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
    db.attendance.findMany({
      where: { gymId, customerId: id },
      select: { id: true, createdAt: true, isException: true },
      orderBy: { createdAt: "desc" },
      take: 20,
    }),
  ]);
  const paymentLabel: Record<string, string> = {
    CONFIRMED: "Pago confirmado",
    PENDING: "Pago pendiente de revisión",
    REJECTED: "Pago rechazado",
  };
  const events: TimelineEvent[] = [
    { id: `alta-${id}`, kind: "created", title: "Alta del socio", at: customer.createdAt.toISOString() },
    ...memberships.map((m) => ({
      id: m.id,
      kind: "membership" as const,
      title: `Membresía ${m.planName}`,
      at: m.createdAt.toISOString(),
    })),
    ...payments.map((p) => ({
      id: p.id,
      kind: "payment" as const,
      title: `${paymentLabel[p.status] ?? "Pago"} · Q ${p.amount.toFixed(2)}`,
      at: p.createdAt.toISOString(),
      href: `/pagos/${p.id}`,
    })),
    ...messages.map((m) => ({
      id: m.id,
      kind: "whatsapp" as const,
      title: m.status === "MANUAL_REPORTED" ? "WhatsApp: envío declarado" : "WhatsApp preparado, sin confirmar envío",
      at: (m.reportedAt ?? m.createdAt).toISOString(),
    })),
    ...states.map((s) => ({
      id: s.id,
      kind: "state" as const,
      title: s.operation === "FREEZE" ? "Membresía congelada" : "Membresía reanudada",
      at: s.createdAt.toISOString(),
    })),
    ...visits.map((v) => ({
      id: v.id,
      kind: "visit" as const,
      title: v.isException ? "Ingreso con excepción" : "Visita registrada",
      at: v.createdAt.toISOString(),
    })),
  ];
  return events.sort((a, b) => b.at.localeCompare(a.at)).slice(0, 30);
}
