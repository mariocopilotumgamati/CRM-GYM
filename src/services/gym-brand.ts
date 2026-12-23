import "server-only";
import { createHash } from "node:crypto";
import { cache } from "react";
import { getDb } from "@/lib/db";
import type { AuthContext } from "@/lib/auth/types";
import { AppError } from "@/lib/errors";
import { brandSchema, type GymBrand, type LogoFile } from "@/lib/gym-brand";
import { validateLogo } from "@/lib/security/logo";
import { lockGym } from "@/lib/tenant-lock";
import { assertAdmin } from "@/lib/auth/roles";

const conflict = () => new AppError("CONFLICT", "La marca cambió. Recarga la configuración antes de guardar.", 409);

/** Se consulta una vez por solicitud: el layout y Ajustes la piden con el mismo contexto de sesión. */
export const getGymBrand = cache(async (ctx: AuthContext): Promise<GymBrand> => {
  const gym = await getDb().gym.findUniqueOrThrow({
    where: { id: ctx.gym.id },
    select: { name: true, primaryColor: true, brandVersion: true, logo: { select: { gymId: true } } },
  });
  return {
    name: gym.name,
    primaryColor: gym.primaryColor,
    version: gym.brandVersion,
    logoUrl: gym.logo ? `/api/gym/logo?v=${gym.brandVersion}` : null,
  };
});

export async function getGymLogo(ctx: AuthContext) {
  const logo = await getDb().gymLogo.findUnique({
    where: { gymId: ctx.gym.id },
    select: { bytes: true, mimeType: true, gym: { select: { brandVersion: true } } },
  });
  if (!logo) throw new AppError("NOT_FOUND", "Logo no disponible.", 404);
  // `version` coincide con el `?v=` de logoUrl: permite guardar en el navegador solo el logo vigente.
  return { bytes: logo.bytes, mimeType: logo.mimeType, version: String(logo.gym.brandVersion) };
}

export async function saveGymBrand(ctx: AuthContext, input: unknown, file?: LogoFile) {
  assertAdmin(ctx, "Solo ADMIN puede configurar la marca.");
  const d = brandSchema.parse(input);
  if (d.removeLogo && file) throw new AppError("LOGO", "Elige subir o quitar el logo, no ambas opciones.", 400);
  if (file) await validateLogo(file);
  const fingerprint = createHash("sha256")
    .update(
      JSON.stringify({
        ...d,
        file: file ? { mimeType: file.mimeType, hash: createHash("sha256").update(file.bytes).digest("hex") } : null,
      }),
    )
    .digest("hex");
  return getDb().$transaction(async (tx) => {
    await lockGym(tx, ctx.gym.id);
    const old = await tx.auditLog.findFirst({
      where: {
        gymId: ctx.gym.id,
        action: "GYM_BRAND_UPDATED",
        metadata: { path: ["requestKey"], equals: d.requestKey },
      },
      select: { actorId: true, metadata: true },
    });
    if (old) {
      if (old.actorId !== ctx.user.id || (old.metadata as { fingerprint?: string })?.fingerprint !== fingerprint)
        throw conflict();
      return;
    }
    const result = await tx.gym.updateMany({
      where: { id: ctx.gym.id, brandVersion: d.version },
      data: { name: d.name, primaryColor: d.primaryColor, brandVersion: { increment: 1 } },
    });
    if (!result.count) throw conflict();
    if (d.removeLogo) await tx.gymLogo.deleteMany({ where: { gymId: ctx.gym.id } });
    else if (file)
      await tx.gymLogo.upsert({
        where: { gymId: ctx.gym.id },
        create: { gymId: ctx.gym.id, bytes: new Uint8Array(file.bytes), mimeType: file.mimeType },
        update: { bytes: new Uint8Array(file.bytes), mimeType: file.mimeType },
      });
    await tx.auditLog.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: "GYM_BRAND_UPDATED",
        entity: "Gym",
        entityId: ctx.gym.id,
        metadata: {
          requestKey: d.requestKey,
          fingerprint,
          name: d.name,
          primaryColor: d.primaryColor,
          logo: d.removeLogo ? "REMOVED" : file ? "SAVED" : "UNCHANGED",
          version: d.version + 1,
        },
      },
    });
  });
}

/** Ajustes (ADMIN): cuentas activas y contactos y licencia del gimnasio. */
export async function getGymSettingsSummary(session: AuthContext) {
  assertAdmin(session, "Solo administración abre los ajustes.");
  const userCount = await getDb().user.count({ where: { gymId: session.gym.id, isActive: true } });

  const contacts = await getDb().gym.findUniqueOrThrow({
    where: { id: session.gym.id },
    select: { whatsapp: true, adminWhatsapp: true, contactVersion: true, licenseUntil: true },
  });
  return { userCount, contacts };
}
