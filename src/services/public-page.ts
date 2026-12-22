import "server-only";
import { cache } from "react";
import { getDb } from "@/lib/db";
import type { AuthContext } from "@/lib/auth/types";
import { AppError } from "@/lib/errors";
import { assertAdmin } from "@/lib/auth/roles";
import { publicPageSchema, type PublicGym } from "@/lib/public-page";

/**
 * Lectura pública: solo con la página activada por ADMIN y el gimnasio activo. Selecciona campos explícitos;
 * los planes son los activos con su precio real. Sin sesión, sin socios, pagos ni empleados.
 */
export const getPublicGym = cache(async (slug: string): Promise<PublicGym | null> => {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  const gym = await getDb().gym.findFirst({
    where: { slug, isActive: true, publicPageEnabled: true },
    select: {
      id: true,
      slug: true,
      name: true,
      primaryColor: true,
      publicDescription: true,
      publicAddress: true,
      publicMapUrl: true,
      publicHours: true,
      whatsapp: true,
    },
  });
  if (!gym) return null;
  const plans = await getDb().membershipPlan.findMany({
    where: { gymId: gym.id, isActive: true },
    orderBy: [{ price: "asc" }, { name: "asc" }],
    take: 12,
    select: { id: true, name: true, durationDays: true, price: true },
  });
  return {
    slug: gym.slug,
    name: gym.name,
    primaryColor: gym.primaryColor,
    description: gym.publicDescription,
    address: gym.publicAddress,
    mapUrl: gym.publicMapUrl,
    hours: gym.publicHours,
    whatsapp: gym.whatsapp,
    plans: plans.map((plan) => ({ ...plan, price: plan.price.toFixed(2) })),
  };
});

export async function getPublicPageSettings(ctx: AuthContext) {
  assertAdmin(ctx, "Solo ADMIN configura la página pública.");
  return getDb().gym.findUniqueOrThrow({
    where: { id: ctx.gym.id },
    select: {
      publicPageEnabled: true,
      publicDescription: true,
      publicAddress: true,
      publicMapUrl: true,
      publicHours: true,
      publicVersion: true,
    },
  });
}

export async function savePublicPage(ctx: AuthContext, input: unknown) {
  assertAdmin(ctx, "Solo ADMIN configura la página pública.");
  const d = publicPageSchema.parse(input);
  if (d.publicPageEnabled && !d.publicDescription && !d.publicAddress && !d.publicHours)
    throw new AppError(
      "PUBLIC_PAGE",
      "Escribe al menos la descripción, la dirección o el horario antes de publicarla.",
      400,
    );
  await getDb().$transaction(async (tx) => {
    const result = await tx.gym.updateMany({
      where: { id: ctx.gym.id, publicVersion: d.version },
      data: {
        publicPageEnabled: d.publicPageEnabled,
        publicDescription: d.publicDescription,
        publicAddress: d.publicAddress,
        publicMapUrl: d.publicMapUrl,
        publicHours: d.publicHours,
        publicVersion: { increment: 1 },
      },
    });
    if (!result.count)
      throw new AppError("CONFLICT", "La página pública cambió. Recarga Ajustes antes de guardar.", 409);
    await tx.auditLog.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: "PUBLIC_PAGE_UPDATED",
        entity: "Gym",
        entityId: ctx.gym.id,
        // Solo el estado: los textos son públicos pero no hace falta duplicarlos en auditoría.
        metadata: { enabled: d.publicPageEnabled },
      },
    });
  });
}
