import "server-only";
import { randomBytes } from "node:crypto";
import { getDb } from "@/lib/db";
import type { AuthContext } from "@/lib/auth/types";
import { AppError } from "@/lib/errors";
import { customerSchema, planSchema, civilDate, membershipEnd, todayGuatemala } from "@/lib/membership-rules";
import { z } from "zod";
import { bestPromotionQuote } from "@/lib/promotion-rules";
import { lockGym } from "@/lib/tenant-lock";
import {
  DIRECTORY_FILTERS,
  DIRECTORY_PAGE_SIZE,
  filterWhere,
  searchWhere,
  type DirectoryFilter,
} from "@/services/customer-directory";
import { loadEnrollmentOptions } from "@/services/enrollment-options";
import type { Prisma } from "@/generated/prisma/client";
import { getAvailablePromotions } from "@/services/promotions";
import { qrShareState } from "@/services/qr-share";
import { customerTimeline } from "@/services/customer-timeline";

const denied = () => new AppError("FORBIDDEN", "No tienes permiso para esta operación.", 403);
const conflict = () => new AppError("CONFLICT", "El registro cambió o no está disponible. Recarga la página.", 409);
export async function saveCustomer(ctx: AuthContext, input: unknown) {
  const data = customerSchema.parse(input);
  return getDb().$transaction(async (tx) => {
    await lockGym(tx, ctx.gym.id);
    const duplicate = await tx.customer.findFirst({
      where: {
        gymId: ctx.gym.id,
        id: { not: data.id ?? "" },
        OR: [
          { phone: data.phone },
          {
            firstName: { equals: data.firstName, mode: "insensitive" },
            lastName: { equals: data.lastName, mode: "insensitive" },
          },
        ],
      },
    });
    if (duplicate && !data.allowDuplicate)
      throw new AppError("DUPLICATE", `Posible duplicado: ${duplicate.code}. Revisa la lista antes de confirmar.`, 409);
    const { id, version, allowDuplicate, ...fields } = data;
    const values = { ...fields, birthDate: fields.birthDate ? new Date(`${fields.birthDate}T00:00:00Z`) : null };
    let customerId = id;
    if (id) {
      const result = await tx.customer.updateMany({
        where: { id, gymId: ctx.gym.id, version, isActive: true },
        data: { ...values, version: { increment: 1 } },
      });
      if (!result.count) throw conflict();
    } else {
      const customer = await tx.customer.create({
        data: {
          ...values,
          gymId: ctx.gym.id,
          code: `MG-${randomBytes(6).toString("hex").toUpperCase()}`,
          qrToken: randomBytes(32).toString("base64url"),
          qrVersion: 1,
        },
      });
      customerId = customer.id;
    }
    await tx.auditLog.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: id ? "CUSTOMER_UPDATED" : "CUSTOMER_CREATED",
        entity: "Customer",
        entityId: customerId,
        metadata: { duplicateAcknowledged: !!duplicate && allowDuplicate },
      },
    });
    return customerId!;
  });
}
export async function archiveCustomer(ctx: AuthContext, id: string, version: number) {
  if (ctx.user.role !== "ADMIN") throw denied();
  ({ id, version } = z
    .object({ id: z.string().min(1), version: z.coerce.number().int().positive() })
    .parse({ id, version }));
  await getDb().$transaction(async (tx) => {
    await lockGym(tx, ctx.gym.id);
    const result = await tx.customer.updateMany({
      where: { id, gymId: ctx.gym.id, version, isActive: true },
      data: { isActive: false, version: { increment: 1 } },
    });
    if (!result.count) throw conflict();
    await tx.auditLog.create({
      data: { gymId: ctx.gym.id, actorId: ctx.user.id, action: "CUSTOMER_ARCHIVED", entity: "Customer", entityId: id },
    });
  });
}
/** Archivado en lote: todo o nada, con la misma regla y auditoría que el individual. */
export async function archiveCustomers(ctx: AuthContext, input: unknown) {
  if (ctx.user.role !== "ADMIN") throw denied();
  const items = z
    .array(z.object({ id: z.string().min(1).max(60), version: z.number().int().positive() }))
    .min(1)
    .max(100)
    .parse(input);
  await getDb().$transaction(async (tx) => {
    await lockGym(tx, ctx.gym.id);
    for (const item of items) {
      const result = await tx.customer.updateMany({
        where: { id: item.id, gymId: ctx.gym.id, version: item.version, isActive: true },
        data: { isActive: false, version: { increment: 1 } },
      });
      if (!result.count) throw conflict();
      await tx.auditLog.create({
        data: {
          gymId: ctx.gym.id,
          actorId: ctx.user.id,
          action: "CUSTOMER_ARCHIVED",
          entity: "Customer",
          entityId: item.id,
        },
      });
    }
  });
  return items.length;
}
export async function savePlan(ctx: AuthContext, input: unknown) {
  if (ctx.user.role !== "ADMIN") throw denied();
  const { id, version, ...data } = planSchema.parse(input);
  return getDb().$transaction(async (tx) => {
    await lockGym(tx, ctx.gym.id);
    let planId = id;
    if (id) {
      const r = await tx.membershipPlan.updateMany({
        where: { id, gymId: ctx.gym.id, version },
        data: { ...data, version: { increment: 1 } },
      });
      if (!r.count) throw conflict();
    } else {
      planId = (await tx.membershipPlan.create({ data: { ...data, gymId: ctx.gym.id } })).id;
    }
    await tx.auditLog.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: "PLAN_SAVED",
        entity: "MembershipPlan",
        entityId: planId,
      },
    });
    return planId!;
  });
}
const requestSchema = z.object({
  customerId: z.string().min(1),
  planId: z.string().min(1),
  startDate: civilDate,
  requestKey: z.string().uuid(),
  expectedTotal: z
    .string()
    .regex(/^\d{1,10}(\.\d{1,2})?$/)
    .optional(),
  expectedPromotionId: z.string().max(128).optional(),
});
export async function requestMembership(ctx: AuthContext, input: unknown) {
  const data = requestSchema.parse(input);
  return getDb().$transaction(async (tx) => {
    await lockGym(tx, ctx.gym.id);
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${data.requestKey}, 0))`;
    const existing = await tx.membership.findUnique({ where: { requestKey: data.requestKey } });
    if (existing) {
      if (
        existing.gymId !== ctx.gym.id ||
        existing.customerId !== data.customerId ||
        existing.planId !== data.planId ||
        existing.startDate.toISOString().slice(0, 10) !== data.startDate
      )
        throw conflict();
      return existing.id;
    }
    const customer = await tx.customer.findFirst({ where: { id: data.customerId, gymId: ctx.gym.id, isActive: true } });
    const plan = await tx.membershipPlan.findFirst({ where: { id: data.planId, gymId: ctx.gym.id, isActive: true } });
    if (!customer || !plan) throw conflict();
    const now = new Date();
    const promotions = await tx.promotion.findMany({
      where: {
        gymId: ctx.gym.id,
        isActive: true,
        startsAt: { lte: now },
        endsAt: { gte: now },
        items: { some: { planId: plan.id } },
      },
      include: { items: { select: { productId: true, planId: true, quantity: true } } },
    });
    const quote = bestPromotionQuote(
      [{ planId: plan.id, quantity: 1, unitPrice: plan.price.toFixed(2) }],
      promotions.map((promotion) => ({ ...promotion, value: promotion.value.toFixed(2) })),
      now,
    );
    if (quote.appliedTotal === "0.00")
      throw new AppError("FREE_MEMBERSHIP", "La promoción no puede dejar una membresía sin un cobro confirmado.", 409);
    if (
      data.expectedTotal !== undefined &&
      (data.expectedTotal !== quote.appliedTotal || (data.expectedPromotionId ?? "") !== (quote.promotionId ?? ""))
    )
      throw new AppError(
        "QUOTE_CHANGED",
        "El precio o la promoción cambió. No se creó la solicitud; revisa el importe y confirma de nuevo.",
        409,
      );
    const end = membershipEnd(data.startDate, plan.durationDays);
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${customer.id}, 0))`;
    const overlap = await tx.membership.findFirst({
      where: {
        gymId: ctx.gym.id,
        customerId: customer.id,
        status: { in: ["PENDING", "ACTIVE", "FROZEN"] },
        startDate: { lte: end },
        endDate: { gte: new Date(`${data.startDate}T00:00:00Z`) },
      },
    });
    if (overlap)
      throw new AppError(
        "OVERLAP",
        "Ya existe una membresía o solicitud para esas fechas. Elige una fecha posterior o cancela la solicitud anterior.",
        409,
      );
    const membershipData = {
      customerId: data.customerId,
      planId: data.planId,
      startDate: data.startDate,
      requestKey: data.requestKey,
    };
    const membership = await tx.membership.create({
      data: {
        ...membershipData,
        gymId: ctx.gym.id,
        startDate: new Date(`${data.startDate}T00:00:00Z`),
        endDate: end,
        planName: plan.name,
        basePrice: plan.price,
        appliedPrice: quote.appliedTotal,
        promotionId: quote.promotionId ?? null,
      },
    });
    await tx.auditLog.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: "MEMBERSHIP_REQUESTED",
        entity: "Membership",
        entityId: membership.id,
        metadata: {
          basePrice: quote.baseTotal,
          appliedPrice: quote.appliedTotal,
          discountAmount: quote.discountAmount,
          promotionId: quote.promotionId ?? null,
        },
      },
    });
    return membership.id;
  });
}
export async function cancelMembership(ctx: AuthContext, id: string) {
  if (ctx.user.role !== "ADMIN") throw denied();
  id = z.string().min(1).parse(id);
  await getDb().$transaction(async (tx) => {
    await lockGym(tx, ctx.gym.id);
    if (
      await tx.payment.findFirst({
        where: { gymId: ctx.gym.id, membershipId: id, status: { in: ["PENDING", "CONFIRMED"] } },
      })
    )
      throw new AppError("PAYMENT_EXISTS", "Resuelve el pago asociado antes de cancelar la solicitud.", 409);
    const r = await tx.membership.updateMany({
      where: { id, gymId: ctx.gym.id, status: "PENDING" },
      data: { status: "CANCELLED" },
    });
    if (!r.count) throw conflict();
    await tx.auditLog.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: "MEMBERSHIP_CANCELLED",
        entity: "Membership",
        entityId: id,
      },
    });
  });
}

/** Datos para imprimir la credencial: solo socios activos con QR vigente. */
export function getPrintableCredential(ctx: AuthContext, customerId: string) {
  return getDb().customer.findFirst({
    where: { id: customerId, gymId: ctx.gym.id, isActive: true, qrToken: { not: null } },
    select: { code: true, firstName: true, lastName: true, qrVersion: true },
  });
}

/** Pantalla Rutinas: socios activos que coinciden con la búsqueda y las 30 rutinas más recientes. */
export async function getRoutinesBoard(context: AuthContext, query: string) {
  const [customers, routines] = await Promise.all([
    getDb().customer.findMany({
      where: {
        gymId: context.gym.id,
        isActive: true,
        ...(query
          ? {
              OR: ["code", "firstName", "lastName"].map((field) => ({
                [field]: { contains: query, mode: "insensitive" as const },
              })),
            }
          : {}),
      },
      orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
      take: 100,
      select: { id: true, code: true, firstName: true, lastName: true },
    }),
    getDb().trainingRoutine.findMany({
      where: { gymId: context.gym.id },
      orderBy: { createdAt: "desc" },
      take: 30,
      include: { customer: { select: { code: true, firstName: true, lastName: true } }, exercises: true },
    }),
  ]);
  return { customers, routines };
}

/** Todos los planes del gimnasio (activos e inactivos), en el orden en que se crearon. */
export function listPlans(ctx: AuthContext) {
  return getDb().membershipPlan.findMany({ where: { gymId: ctx.gym.id }, orderBy: { createdAt: "asc" } });
}

/** Últimas 100 membresías del gimnasio con su socio y promoción. */
export function listRecentMemberships(ctx: AuthContext) {
  return getDb().membership.findMany({
    where: { gymId: ctx.gym.id },
    include: { customer: true, promotion: { select: { name: true } } },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
}

/**
 * Directorio de clientes: filtros, búsqueda y conteos se resuelven en la base, así los números reflejan todo el
 * directorio y no solo la página visible.
 */
export async function getCustomerDirectoryPage(
  ctx: AuthContext,
  {
    q,
    archived,
    filter,
    page,
    today,
  }: { q: string; archived: boolean; filter: DirectoryFilter; page: number; today: string },
) {
  const db = getDb();
  const base: Prisma.CustomerWhereInput = { gymId: ctx.gym.id, isActive: !archived, ...searchWhere(q) };
  const [options, counts, customers] = await Promise.all([
    loadEnrollmentOptions(ctx),
    Promise.all(
      DIRECTORY_FILTERS.map((key) => db.customer.count({ where: { AND: [base, filterWhere(key, today)] } })),
    ).then(
      (values) =>
        Object.fromEntries(DIRECTORY_FILTERS.map((key, index) => [key, values[index]!])) as Record<
          DirectoryFilter,
          number
        >,
    ),
    db.customer.findMany({
      where: { AND: [base, filterWhere(filter, today)] },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * DIRECTORY_PAGE_SIZE,
      take: DIRECTORY_PAGE_SIZE,
      include: {
        memberships: {
          where: { status: { not: "CANCELLED" } },
          orderBy: { endDate: "desc" },
          take: 5,
          select: { id: true, status: true, planName: true, startDate: true, endDate: true, appliedPrice: true },
        },
        attendance: { orderBy: { createdAt: "desc" }, take: 3, select: { createdAt: true } },
      },
    }),
  ]);
  return { options, counts, customers };
}

/**
 * Ficha del cliente: todas las lecturas dependen solo del socio y del gimnasio, así que se piden a la vez.
 * STAFF solo ve los cobros que registró. `customer` es null si el socio no es de este gimnasio.
 */
export async function getCustomerProfile(ctx: AuthContext, id: string) {
  const db = getDb();
  const [
    customer,
    plans,
    planPromotions,
    photo,
    portalAccount,
    stateEvents,
    share,
    activity,
    visits,
    payments,
    recentVisits,
  ] = await Promise.all([
    db.customer.findFirst({
      where: { id, gymId: ctx.gym.id },
      include: { memberships: { orderBy: { startDate: "desc" }, include: { promotion: { select: { name: true } } } } },
    }),
    db.membershipPlan.findMany({ where: { gymId: ctx.gym.id, isActive: true }, orderBy: { name: "asc" } }),
    getAvailablePromotions(ctx, "plan"),
    db.customerPhoto.findFirst({
      where: { customerId: id, gymId: ctx.gym.id },
      select: { id: true, updatedAt: true },
    }),
    db.memberPortalAccount.findUnique({
      where: { customerId_gymId: { customerId: id, gymId: ctx.gym.id } },
      select: { isActive: true, mustChangePassword: true },
    }),
    db.membershipStateEvent.findMany({
      where: { gymId: ctx.gym.id, membership: { customerId: id } },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: { id: true, operation: true, reason: true, createdAt: true, actor: { select: { name: true } } },
    }),
    qrShareState(ctx, id),
    customerTimeline(ctx, id),
    db.attendance.findMany({
      where: { gymId: ctx.gym.id, customerId: id },
      orderBy: { createdAt: "desc" },
      take: 30,
      include: { actor: { select: { name: true } } },
    }),
    db.payment.findMany({
      where: {
        gymId: ctx.gym.id,
        membership: { customerId: id },
        ...(ctx.user.role === "STAFF" ? { recordedById: ctx.user.id } : {}),
      },
      select: { id: true, amount: true, status: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
    db.attendance.count({
      where: {
        gymId: ctx.gym.id,
        customerId: id,
        createdAt: { gte: new Date(Date.parse(todayGuatemala()) - 30 * 86400000) },
      },
    }),
  ]);

  return {
    customer,
    plans,
    planPromotions,
    photo,
    portalAccount,
    stateEvents,
    share,
    activity,
    visits,
    payments,
    recentVisits,
  };
}
