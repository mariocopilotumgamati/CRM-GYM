import "server-only";
import {gymAvailable} from "@/lib/license";
import { createHash } from "node:crypto";
import { getDb } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { DUMMY_PASSWORD_HASH, verifyPassword } from "@/lib/security/password";
import { createSessionToken, hashSessionToken, SESSION_DURATION_MS } from "@/lib/auth/tokens";
import { loginSchema, type LoginInput } from "@/lib/auth/validation";

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;

export async function reserveLoginAttempt(key: string): Promise<boolean> {
  const db = getDb();
  return db.$transaction(async (tx) => {
    // A transaction-scoped lock keeps the counter correct across concurrent processes.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
    const now = new Date();
    await tx.loginAttempt.deleteMany({ where: { windowStartedAt: { lt: new Date(now.getTime() - 24 * 60 * 60 * 1000) } } });
    const existing = await tx.loginAttempt.findUnique({ where: { key } });
    if (existing && now.getTime() - existing.windowStartedAt.getTime() < WINDOW_MS) {
      if (existing.attempts >= MAX_ATTEMPTS) return false;
      await tx.loginAttempt.update({ where: { key }, data: { attempts: { increment: 1 } } });
    } else {
      await tx.loginAttempt.upsert({ where: { key }, create: { key, attempts: 1, windowStartedAt: now }, update: { attempts: 1, windowStartedAt: now } });
    }
    return true;
  });
}

export async function authenticate(input: LoginInput): Promise<{ token: string; expiresAt: Date }> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) throw new AppError("INVALID_CREDENTIALS", "Revisa el correo y la contraseña.", 400);
  const { gymSlug, email, password } = parsed.data;
  const key = createHash("sha256").update(`${gymSlug ?? ""}\0${email}`).digest("hex");
  if (!(await reserveLoginAttempt(key))) {
    throw new AppError("TOO_MANY_ATTEMPTS", "Demasiados intentos. Espera 15 minutos antes de volver a intentar.", 429);
  }
  const db = getDb();
  // Sin identificador, el gimnasio sale de la cuenta: la contraseña debe abrir exactamente una.
  const candidates = await db.user.findMany({ where: { email, ...(gymSlug && { gym: { slug: gymSlug } }) }, include: { gym: true }, take: 5 });
  if (!candidates.length) await verifyPassword(password, DUMMY_PASSWORD_HASH);
  const matches = [];
  for (const candidate of candidates) {
    if (await verifyPassword(password, candidate.passwordHash) && candidate.isActive && gymAvailable(candidate.gym)) matches.push(candidate);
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
    const current = await tx.user.findUnique({ where: { id_gymId: { id: user.id, gymId: user.gymId } }, include: { gym: true } });
    if (!current?.isActive || !gymAvailable(current.gym) || current.passwordHash !== user.passwordHash || current.email !== email) {
      throw new AppError("INVALID_CREDENTIALS", "Revisa el correo y la contraseña.", 400);
    }
    await tx.session.deleteMany({ where: { gymId: user.gymId, userId: user.id, expiresAt: { lte: new Date() } } });
    await tx.session.create({ data: { gymId: user.gymId, userId: user.id, tokenHash, expiresAt } });
    await tx.user.update({ where: { id_gymId: { id: user.id, gymId: user.gymId } }, data: { lastLoginAt: new Date() } });
    await tx.auditLog.create({ data: { gymId: user.gymId, actorId: user.id, action: "AUTH_LOGIN", entity: "User", entityId: user.id } });
    await tx.loginAttempt.deleteMany({ where: { key } });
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
      await tx.auditLog.create({ data: { gymId: session.gymId, actorId: session.userId, action: "AUTH_LOGOUT", entity: "User", entityId: session.userId } });
    }
  });
}
