import "server-only";
import type { AuthContext } from "@/lib/auth/types";
import { getDb } from "@/lib/db";
import { todayGuatemala } from "@/lib/membership-rules";

export type CollectionKind = "pending" | "overdue" | "soon";
export type CollectionRow = {
  customerId: string; name: string; firstName: string; code: string; phone: string; canMessage: boolean;
  plan: string; endDate: string; days: number; price: string; kind: CollectionKind; membershipId: string;
  messageKey: string; message: string;
};

const DAY = 86400000;
const OVERDUE_WINDOW_DAYS = 90;
const SOON_WINDOW_DAYS = 7;

/** Socios que requieren atención de cobro. Solo lectura; usa la membresía más reciente de cada socio. */
export async function getCollections(ctx: AuthContext, newKey: () => string): Promise<CollectionRow[]> {
  const today = todayGuatemala();
  const t0 = new Date(`${today}T00:00:00Z`).getTime();
  const since = new Date(t0 - OVERDUE_WINDOW_DAYS * DAY);
  const memberships = await getDb().membership.findMany({
    where: { gymId: ctx.gym.id, status: { in: ["PENDING", "ACTIVE"] }, endDate: { gte: since }, customer: { isActive: true } },
    orderBy: { endDate: "desc" }, take: 2000,
    select: { id: true, status: true, planName: true, endDate: true, appliedPrice: true, payments: { where: { status: { in: ["PENDING", "CONFIRMED"] } }, select: { id: true } },
      customer: { select: { id: true, code: true, firstName: true, lastName: true, phone: true, whatsapp: true, communicationConsent: true } } },
  });
  const latest = new Map<string, (typeof memberships)[number]>();
  for (const m of memberships) if (!latest.has(m.customer.id)) latest.set(m.customer.id, m);
  const rows: CollectionRow[] = [];
  for (const m of latest.values()) {
    const end = m.endDate.toISOString().slice(0, 10);
    const days = Math.round((m.endDate.getTime() - t0) / DAY);
    const unpaid = m.status === "PENDING" && !m.payments.length;
    const kind: CollectionKind | null = unpaid ? "pending" : m.status === "ACTIVE" && days < 0 ? "overdue" : m.status === "ACTIVE" && days <= SOON_WINDOW_DAYS ? "soon" : null;
    if (!kind) continue;
    const c = m.customer, first = c.firstName, gym = ctx.gym.name;
    const message = kind === "pending" ? `Hola ${first}, tienes pendiente el pago de tu membresía ${m.planName} en ${gym}. Cuando puedas, pasa por recepción para completarlo.`
      : kind === "overdue" ? `Hola ${first}, tu membresía ${m.planName} en ${gym} venció el ${end}. Cuando quieras renovar, aquí te esperamos.`
      : `Hola ${first}, te recordamos que tu membresía ${m.planName} en ${gym} vence el ${end}. ¡Te esperamos para renovar!`;
    rows.push({ customerId: c.id, name: `${c.firstName} ${c.lastName}`, firstName: first, code: c.code, phone: c.phone, canMessage: c.communicationConsent && !!c.whatsapp,
      plan: m.planName, endDate: end, days, price: m.appliedPrice.toFixed(2), kind, membershipId: m.id, messageKey: newKey(), message });
  }
  const order = { overdue: 0, pending: 1, soon: 2 } as const;
  return rows.sort((a, b) => order[a.kind] - order[b.kind] || a.days - b.days);
}
