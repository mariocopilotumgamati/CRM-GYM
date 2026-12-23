import "server-only";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { AuthContext } from "@/lib/auth/types";
import { lockGym } from "@/lib/tenant-lock";
import { assertAdmin } from "@/lib/auth/roles";

const conflict = () =>
  new AppError(
    "CONFLICT",
    "La promoción cambió o sus productos ya no están disponibles. Recarga e inténtalo de nuevo.",
    409,
  );
const localDateTime = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
  .refine((value) => {
    const date = new Date(`${value}:00Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 16) === value;
  }, "Fecha y hora inválidas");
const promotionItemSchema = z
  .object({
    productId: z.string().min(1).optional(),
    planId: z.string().min(1).optional(),
    quantity: z.coerce.number().int().min(1).max(10000),
  })
  .refine((item) => Boolean(item.productId) !== Boolean(item.planId), "Elige un producto o un plan.");
const promotionSchema = z
  .object({
    id: z.string().min(1).optional(),
    version: z.coerce.number().int().positive().default(1),
    requestKey: z.string().uuid(),
    name: z.string().trim().min(1).max(120),
    kind: z.enum(["PERCENT", "AMOUNT", "COMBO"]),
    value: z.string().regex(/^\d{1,10}(\.\d{1,2})?$/, "Usa un importe con hasta dos decimales."),
    startsAt: localDateTime,
    endsAt: localDateTime,
    isActive: z.boolean(),
    items: z.array(promotionItemSchema).min(1).max(50),
  })
  .superRefine((promotion, context) => {
    const value = Number(promotion.value);
    if (!Number.isFinite(value) || value < 0 || (promotion.kind === "PERCENT" && value > 100)) {
      context.addIssue({ code: "custom", path: ["value"], message: "El porcentaje debe estar entre 0 y 100." });
    }
    if (new Date(`${promotion.endsAt}:00-06:00`) <= new Date(`${promotion.startsAt}:00-06:00`)) {
      context.addIssue({
        code: "custom",
        path: ["endsAt"],
        message: "La fecha final debe ser posterior a la inicial.",
      });
    }
    const targets = promotion.items.map((item) => item.productId ?? item.planId);
    if (new Set(targets).size !== targets.length) {
      context.addIssue({ code: "custom", path: ["items"], message: "No repitas productos o planes." });
    }
    const isPlanPromotion = Boolean(promotion.items[0]?.planId);
    if (
      promotion.items.some((item) => Boolean(item.planId) !== isPlanPromotion) ||
      (isPlanPromotion && (promotion.items.length !== 1 || promotion.items[0].quantity !== 1))
    ) {
      context.addIssue({
        code: "custom",
        path: ["items"],
        message: "Una promoción de membresía aplica a un plan y una unidad.",
      });
    }
  });

function businessDate(value: string) {
  return new Date(`${value}:00-06:00`);
}

function sameRequest(
  existing: {
    id: string;
    gymId: string;
    name: string;
    kind: string;
    value: { toFixed: (digits: number) => string };
    startsAt: Date;
    endsAt: Date;
    isActive: boolean;
    items: { productId: string | null; planId: string | null; quantity: number }[];
  },
  data: z.infer<typeof promotionSchema>,
) {
  const [whole, fraction = ""] = data.value.split(".");
  const normalizedValue = `${BigInt(whole)}.${fraction.padEnd(2, "0")}`;
  const oldItems = existing.items.map((item) => `${item.productId ?? ""}:${item.planId ?? ""}:${item.quantity}`).sort();
  const newItems = data.items.map((item) => `${item.productId ?? ""}:${item.planId ?? ""}:${item.quantity}`).sort();
  return (
    (!data.id || existing.id === data.id) &&
    existing.name === data.name &&
    existing.kind === data.kind &&
    existing.value.toFixed(2) === normalizedValue &&
    existing.startsAt.getTime() === businessDate(data.startsAt).getTime() &&
    existing.endsAt.getTime() === businessDate(data.endsAt).getTime() &&
    existing.isActive === data.isActive &&
    oldItems.length === newItems.length &&
    oldItems.every((item, index) => item === newItems[index])
  );
}

export async function savePromotion(ctx: AuthContext, input: unknown) {
  assertAdmin(ctx, "Solo ADMIN puede administrar promociones.");
  const data = promotionSchema.parse(input);
  const start = businessDate(data.startsAt);
  const end = businessDate(data.endsAt);
  return getDb().$transaction(async (tx) => {
    await lockGym(tx, ctx.gym.id);
    const previousRequest = await tx.promotion.findUnique({
      where: { requestKey: data.requestKey },
      include: { items: true },
    });
    if (previousRequest) {
      if (previousRequest.gymId !== ctx.gym.id || !sameRequest(previousRequest, data)) throw conflict();
      return previousRequest.id;
    }

    const productIds = data.items.flatMap((item) => (item.productId ? [item.productId] : []));
    const planIds = data.items.flatMap((item) => (item.planId ? [item.planId] : []));
    const [products, plans] = await Promise.all([
      productIds.length
        ? tx.product.findMany({ where: { gymId: ctx.gym.id, id: { in: productIds } }, select: { id: true } })
        : [],
      planIds.length
        ? tx.membershipPlan.findMany({ where: { gymId: ctx.gym.id, id: { in: planIds } }, select: { id: true } })
        : [],
    ]);
    if (products.length !== productIds.length || plans.length !== planIds.length) throw conflict();

    let promotionId = data.id;
    let version = 1;
    if (data.id) {
      const current = await tx.promotion.findFirst({ where: { id: data.id, gymId: ctx.gym.id } });
      if (!current || current.version !== data.version) throw conflict();
      const updated = await tx.promotion.updateMany({
        where: { id: data.id, gymId: ctx.gym.id, version: data.version },
        data: {
          name: data.name,
          kind: data.kind,
          value: data.value,
          startsAt: start,
          endsAt: end,
          isActive: data.isActive,
          requestKey: data.requestKey,
          version: { increment: 1 },
        },
      });
      if (!updated.count) throw conflict();
      version = data.version + 1;
      await tx.promotionItem.deleteMany({ where: { promotionId: data.id, gymId: ctx.gym.id } });
    } else {
      const promotion = await tx.promotion.create({
        data: {
          gymId: ctx.gym.id,
          name: data.name,
          kind: data.kind,
          value: data.value,
          startsAt: start,
          endsAt: end,
          isActive: data.isActive,
          requestKey: data.requestKey,
        },
      });
      promotionId = promotion.id;
    }

    await tx.promotionItem.createMany({
      data: data.items.map((item) => ({ ...item, promotionId: promotionId!, gymId: ctx.gym.id })),
    });
    await tx.auditLog.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: "PROMOTION_SAVED",
        entity: "Promotion",
        entityId: promotionId!,
        metadata: {
          name: data.name,
          kind: data.kind,
          value: data.value,
          itemCount: data.items.length,
          version,
          requestKey: data.requestKey,
        },
      },
    });
    return promotionId!;
  });
}

export async function getAvailablePromotions(ctx: AuthContext, target: "product" | "plan") {
  const now = new Date();
  const promotions = await getDb().promotion.findMany({
    where: {
      gymId: ctx.gym.id,
      isActive: true,
      startsAt: { lte: now },
      endsAt: { gte: now },
      items: { some: target === "product" ? { productId: { not: null } } : { planId: { not: null } } },
    },
    include: { items: { select: { productId: true, planId: true, quantity: true } } },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
  return promotions.map((promotion) => ({ ...promotion, value: promotion.value.toFixed(2) }));
}

/** Pantalla Promociones (ADMIN): promociones con sus artículos y los productos y planes que pueden incluir. */
export async function getPromotionsBoard(ctx: AuthContext) {
  assertAdmin(ctx, "Solo administración gestiona promociones.");
  const db = getDb();
  const [promotions, products, plans] = await Promise.all([
    db.promotion.findMany({
      where: { gymId: ctx.gym.id },
      include: {
        items: { include: { product: { select: { name: true, sku: true } }, plan: { select: { name: true } } } },
      },
      orderBy: [{ startsAt: "desc" }, { name: "asc" }],
    }),
    db.product.findMany({
      where: { gymId: ctx.gym.id },
      select: { id: true, name: true, sku: true, isActive: true },
      orderBy: { name: "asc" },
      take: 500,
    }),
    db.membershipPlan.findMany({
      where: { gymId: ctx.gym.id },
      select: { id: true, name: true, durationDays: true, isActive: true },
      orderBy: { name: "asc" },
    }),
  ]);
  return { promotions, products, plans };
}
