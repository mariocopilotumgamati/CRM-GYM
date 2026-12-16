import "server-only";
import { randomUUID } from "node:crypto";
import type { AuthContext } from "@/lib/auth/types";
import { getDb } from "@/lib/db";
import { getAvailablePromotions } from "./promotions";

/** Planes, promociones y turno que necesita el formulario de inscripción (página y panel lateral). */
export async function loadEnrollmentOptions(ctx: AuthContext) {
  const db = getDb();
  const [plans, promotions, shift] = await Promise.all([
    db.membershipPlan.findMany({
      where: { gymId: ctx.gym.id, isActive: true },
      orderBy: { price: "asc" },
      select: { id: true, name: true, durationDays: true, price: true },
    }),
    getAvailablePromotions(ctx, "plan"),
    db.cashShift.findFirst({
      where: { gymId: ctx.gym.id, actorId: ctx.user.id, closedAt: null },
      select: { id: true },
    }),
  ]);
  return {
    shiftOpen: !!shift,
    requestKey: randomUUID(),
    paymentKey: randomUUID(),
    plans: plans.map((p) => ({ ...p, price: p.price.toFixed(2) })),
    promotions: promotions.map((p) => ({
      id: p.id,
      name: p.name,
      kind: p.kind,
      value: p.value,
      startsAt: p.startsAt.toISOString(),
      endsAt: p.endsAt.toISOString(),
      isActive: p.isActive,
      items: p.items,
    })),
  };
}
