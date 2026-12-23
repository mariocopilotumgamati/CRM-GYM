import "server-only";
import { GYM_ACCESS_SELECT, gymAvailable } from "@/lib/license";
import { createHash } from "node:crypto";
import { getDb } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { DUMMY_PASSWORD_HASH, verifyPassword } from "@/lib/security/password";
import { createSessionToken, hashSessionToken, SESSION_DURATION_MS } from "@/lib/auth/tokens";
import { loginSchema, type LoginInput } from "@/lib/auth/validation";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;
/** Por IP: varios empleados comparten la IP de recepción, por eso el margen es mayor. */
export const IP_MAX_ATTEMPTS = 30;
/** Techo por cuenta desde cualquier IP: frena el ataque distribuido sin que una sola IP pueda bloquear al dueño. */
export const ACCOUNT_MAX_ATTEMPTS = 100;

const digest = (...parts: string[]) => createHash("sha256").update(parts.join("\0")).digest("hex");
export type AttemptKeys = { ip: string | null; ceiling: string | null; account: string };

/**
 * Claves de límite. Sin IP de confianza se conserva la clave histórica por cuenta (5 intentos).
 * Con IP, los 5 intentos cuentan por cuenta+IP: los fallos de un tercero no bloquean al dueño desde otra red.
 */
export function attemptKeys(
  scope: "login" | "recover",
  account: string,
  ip: string | null,
  legacy: string,
): AttemptKeys {
  if (!ip) return { ip: null, ceiling: null, account: legacy };
  return {
    ip: digest(scope, "ip", ip),
    ceiling: digest(scope, "account", account),
    account: digest(scope, "account-ip", account, ip),
  };
}

export async function reserveAccessAttempt(keys: AttemptKeys): Promise<boolean> {
  if (keys.ip && !(await reserveLoginAttempt(keys.ip, IP_MAX_ATTEMPTS))) return false;
  if (keys.ceiling && !(await reserveLoginAttempt(keys.ceiling, ACCOUNT_MAX_ATTEMPTS))) return false;
  return reserveLoginAttempt(keys.account);
}

/** Tras un acceso correcto se liberan los contadores de la cuenta; el de la IP sigue corriendo. */
export const clearableKeys = (keys: AttemptKeys) => [keys.account, ...(keys.ceiling ? [keys.ceiling] : [])];

export async function reserveLoginAttempt(key: string, max = MAX_ATTEMPTS): Promise<boolean> {
  const db = getDb();
  return db.$transaction(async (tx) => {
    // A transaction-scoped lock keeps the counter correct across concurrent processes.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
    const now = new Date();
    await tx.loginAttempt.deleteMany({
      where: { windowStartedAt: { lt: new Date(now.getTime() - 24 * 60 * 60 * 1000) } },
    });
    const existing = await tx.loginAttempt.findUnique({ where: { key } });
    if (existing && now.getTime() - existing.windowStartedAt.getTime() < WINDOW_MS) {
      if (existing.attempts >= max) return false;
      await tx.loginAttempt.update({ where: { key }, data: { attempts: { increment: 1 } } });
    } else {
      await tx.loginAttempt.upsert({
        where: { key },
        create: { key, attempts: 1, windowStartedAt: now },
        update: { attempts: 1, windowStartedAt: now },
      });
    }
    return true;
  });
}

export async function authenticate(
  input: LoginInput,
  ip: string | null = null,
): Promise<{ token: string; expiresAt: Date }> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) throw new AppError("INVALID_CREDENTIALS", "Revisa el correo y la contraseña.", 400);
  const { gymSlug, email, password } = parsed.data;
  const account = `${gymSlug ?? ""}\0${email}`;
  const keys = attemptKeys("login", account, ip, createHash("sha256").update(account).digest("hex"));
  if (!(await reserveAccessAttempt(keys))) {
    throw new AppError("TOO_MANY_ATTEMPTS", "Demasiados intentos. Espera 15 minutos antes de volver a intentar.", 429);
  }
  const db = getDb();
  // Sin identificador, el gimnasio sale de la cuenta: la contraseña debe abrir exactamente una.
  const candidates = await db.user.findMany({
    where: { email, ...(gymSlug && { gym: { slug: gymSlug } }) },
    include: { gym: { select: GYM_ACCESS_SELECT } },
    take: 5,
  });
  if (!candidates.length) await verifyPassword(password, DUMMY_PASSWORD_HASH);
  const matches = [];
  for (const candidate of candidates) {
    if ((await verifyPassword(password, candidate.passwordHash)) && candidate.isActive && gymAvailable(candidate.gym))
      matches.push(candidate);
  }
  const user = matches.length === 1 ? matches[0] : null;
  if (!user) {
    throw new AppError("INVALID_CREDENTIALS", "Revisa el correo y la contraseña.", 400);
  }
  const { token, tokenHash } = createSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);
  await db.$transaction(async (tx) => {
    // Re-check state and hash under a row lock to avoid issuing a session during revocation.
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${user.id} AND "gymId" = ${user.gymId} FOR UPDATE`;
    const current = await tx.user.findUnique({
      where: { id_gymId: { id: user.id, gymId: user.gymId } },
      include: { gym: { select: GYM_ACCESS_SELECT } },
    });
    if (
      !current?.isActive ||
      !gymAvailable(current.gym) ||
      current.passwordHash !== user.passwordHash ||
      current.email !== email
    ) {
      throw new AppError("INVALID_CREDENTIALS", "Revisa el correo y la contraseña.", 400);
    }
    await tx.session.deleteMany({ where: { gymId: user.gymId, userId: user.id, expiresAt: { lte: new Date() } } });
    await tx.session.create({ data: { gymId: user.gymId, userId: user.id, tokenHash, expiresAt } });
    await tx.user.update({
      where: { id_gymId: { id: user.id, gymId: user.gymId } },
      data: { lastLoginAt: new Date() },
    });
    await tx.auditLog.create({
      data: { gymId: user.gymId, actorId: user.id, action: "AUTH_LOGIN", entity: "User", entityId: user.id },
    });
    await tx.loginAttempt.deleteMany({ where: { key: { in: clearableKeys(keys) } } });
  });
  return { token, expiresAt };
}

export async function revokeSession(token: string): Promise<void> {
  const db = getDb();
  await db.$transaction(async (tx) => {
    const session = await tx.session.findUnique({ where: { tokenHash: hashSessionToken(token) } });
    if (!session) return;
    const result = await tx.session.deleteMany({ where: { id: session.id, gymId: session.gymId } });
    if (result.count > 0) {
      await tx.auditLog.create({
        data: {
          gymId: session.gymId,
          actorId: session.userId,
          action: "AUTH_LOGOUT",
          entity: "User",
          entityId: session.userId,
        },
      });
    }
  });
}
