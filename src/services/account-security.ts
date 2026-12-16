import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { AuthContext } from "@/lib/auth/types";
import { newPasswordSchema, loginSchema } from "@/lib/auth/validation";
import { hashPassword, verifyPassword } from "@/lib/security/password";
import { attemptKeys, clearableKeys, reserveAccessAttempt, reserveLoginAttempt } from "@/lib/auth/service";
const digest = (text: string) => createHash("sha256").update(text).digest("hex");
const invalid = () => new AppError("INVALID_CREDENTIALS", "No se pudo verificar el acceso. Revisa los datos.", 400);
async function throttle(key: string) {
  if (!(await reserveLoginAttempt(digest(`account:${key}`))))
    throw new AppError("RATE_LIMIT", "Espera 15 minutos antes de volver a intentar.", 429);
}

export async function updateOwnSecurity(ctx: AuthContext, input: unknown) {
  const d = z
    .object({
      mode: z.enum(["password", "codes"]),
      currentPassword: z.string().min(1).max(128),
      newPassword: z.string().max(128).default(""),
    })
    .parse(input);
  if (d.mode === "password") newPasswordSchema.parse(d.newPassword);
  await throttle(`${ctx.gym.id}:${ctx.user.id}`);
  const db = getDb();
  const user = await db.user.findFirst({
    where: { id: ctx.user.id, gymId: ctx.gym.id, isActive: true },
    select: { passwordHash: true },
  });
  if (!user || !(await verifyPassword(d.currentPassword, user.passwordHash))) throw invalid();
  const nextHash = d.mode === "password" ? await hashPassword(d.newPassword) : null;
  const codes = d.mode === "codes" ? Array.from({ length: 5 }, () => randomBytes(32).toString("base64url")) : [];
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id=${ctx.user.id} AND "gymId"=${ctx.gym.id} FOR UPDATE`;
    const current = await tx.user.findFirst({
      where: { id: ctx.user.id, gymId: ctx.gym.id, isActive: true, passwordHash: user.passwordHash },
    });
    if (
      !current ||
      !(await tx.session.findFirst({
        where: { id: ctx.sessionId, userId: ctx.user.id, gymId: ctx.gym.id, expiresAt: { gt: new Date() } },
      }))
    )
      throw invalid();
    await tx.recoveryCode.deleteMany({ where: { gymId: ctx.gym.id, userId: ctx.user.id } });
    if (nextHash) {
      await tx.user.update({
        where: { id_gymId: { id: ctx.user.id, gymId: ctx.gym.id } },
        data: { passwordHash: nextHash },
      });
      await tx.session.deleteMany({ where: { gymId: ctx.gym.id, userId: ctx.user.id } });
    } else
      await tx.recoveryCode.createMany({
        data: codes.map((code) => ({ gymId: ctx.gym.id, userId: ctx.user.id, tokenHash: digest(code) })),
      });
    await tx.auditLog.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: nextHash ? "OWN_PASSWORD_CHANGED" : "RECOVERY_CODES_ROTATED",
        entity: "User",
        entityId: ctx.user.id,
      },
    });
  });
  return { codes };
}

export async function recoverAccount(input: unknown, ip: string | null = null) {
  const d = loginSchema
    .omit({ password: true })
    .extend({ code: z.string().regex(/^[A-Za-z0-9_-]{43}$/), newPassword: newPasswordSchema })
    .parse(input);
  const account = `${d.gymSlug ?? ""}:${d.email}`,
    keys = attemptKeys("recover", account, ip, digest(`account:${account}`));
  if (!(await reserveAccessAttempt(keys)))
    throw new AppError("RATE_LIMIT", "Espera 15 minutos antes de volver a intentar.", 429);
  const db = getDb();
  const user = await db.user.findFirst({
    where: {
      email: d.email,
      isActive: true,
      gym: { isActive: true, ...(d.gymSlug && { slug: d.gymSlug }) },
      recoveryCodes: { some: { tokenHash: digest(d.code) } },
    },
    select: { id: true, gymId: true },
  });
  // Keep expensive work comparable for known and unknown accounts.
  const nextHash = await hashPassword(d.newPassword);
  if (!user) throw invalid();
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id=${user.id} AND "gymId"=${user.gymId} FOR UPDATE`;
    if (
      !(await tx.user.findFirst({ where: { id: user.id, gymId: user.gymId, isActive: true, gym: { isActive: true } } }))
    )
      throw invalid();
    const consumed = await tx.recoveryCode.deleteMany({
      where: { gymId: user.gymId, userId: user.id, tokenHash: digest(d.code) },
    });
    if (consumed.count !== 1) throw invalid();
    await tx.recoveryCode.deleteMany({ where: { gymId: user.gymId, userId: user.id } });
    await tx.passkey.deleteMany({ where: { gymId: user.gymId, userId: user.id } });
    await tx.user.update({ where: { id_gymId: { id: user.id, gymId: user.gymId } }, data: { passwordHash: nextHash } });
    await tx.session.deleteMany({ where: { gymId: user.gymId, userId: user.id } });
    await tx.loginAttempt.deleteMany({ where: { key: { in: clearableKeys(keys) } } });
    await tx.auditLog.create({
      data: { gymId: user.gymId, actorId: user.id, action: "ACCOUNT_RECOVERED", entity: "User", entityId: user.id },
    });
  });
}
