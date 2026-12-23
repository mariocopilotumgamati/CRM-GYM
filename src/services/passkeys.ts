import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import {
  generateRegistrationOptions,
  generateAuthenticationOptions,
  verifyRegistrationResponse,
  verifyAuthenticationResponse,
  type RegistrationResponseJSON,
  type AuthenticationResponseJSON,
} from "@simplewebauthn/server";
import { getDb } from "@/lib/db";
import { AppError } from "@/lib/errors";
import type { AuthContext } from "@/lib/auth/types";
import { applicationOrigin } from "@/lib/security/origin";
import { verifyPassword } from "@/lib/security/password";
import { reserveLoginAttempt } from "@/lib/auth/service";
import { createSessionToken, SESSION_DURATION_MS } from "@/lib/auth/tokens";
import { GYM_ACCESS_SELECT, gymAvailable } from "@/lib/license";
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const invalid = () =>
  new AppError("PASSKEY", "No se pudo verificar la passkey. Inicia un nuevo intento o usa tu contraseña.", 400);
function rp() {
  const origin = applicationOrigin();
  return { origin, id: new URL(origin).hostname };
}
export async function startPasskey(input: unknown, ctx?: AuthContext, ip: string | null = null) {
  const d = z
    .object({
      kind: z.enum(["REGISTER", "LOGIN"]),
      password: z.string().max(128).default(""),
      name: z.string().trim().min(1).max(80).default("Mi passkey"),
    })
    .parse(input);
  const db = getDb();
  // Registrar pertenece a la sesión abierta. Ingresar no sabe aún quién es: la credencial lo dirá al terminar.
  const gym =
    d.kind === "REGISTER" && ctx
      ? await db.gym.findFirst({ where: { id: ctx.gym.id, isActive: true }, select: GYM_ACCESS_SELECT })
      : null;
  if (d.kind === "REGISTER" && (!gym || !gymAvailable(gym))) throw invalid();
  // Una ceremonia sin la clave privada no se puede adivinar: el límite solo evita llenar la tabla de desafíos.
  const limited = gym
    ? await reserveLoginAttempt(digest(`passkey:${gym.id}:${ctx?.user.id}`))
    : await reserveLoginAttempt(digest(`passkey-login:${ip ?? "any"}`), ip ? 30 : 300);
  if (!limited) throw new AppError("RATE_LIMIT", "Espera 15 minutos antes de volver a intentar.", 429);
  const config = rp();
  let options;
  if (d.kind === "REGISTER") {
    if (!ctx || !gym) throw invalid();
    const user = await db.user.findFirst({ where: { id: ctx.user.id, gymId: gym.id, isActive: true } });
    if (!user || !(await verifyPassword(d.password, user.passwordHash))) throw invalid();
    const keys = await db.passkey.findMany({ where: { userId: user.id, gymId: gym.id }, select: { id: true } });
    if (keys.length >= 10) throw new AppError("LIMIT", "Revoca una passkey antes de registrar otra (máximo 10).", 400);
    options = await generateRegistrationOptions({
      rpName: gym.name,
      rpID: config.id,
      userName: `${gym.slug}:${user.email}`,
      userID: new TextEncoder().encode(user.id),
      attestationType: "none",
      excludeCredentials: keys,
      // «platform»: el propio dispositivo (Face ID, huella, rostro de Android o Windows Hello), no llaves externas ni QR.
      authenticatorSelection: {
        authenticatorAttachment: "platform",
        residentKey: "required",
        userVerification: "required",
      },
    });
  } else options = await generateAuthenticationOptions({ rpID: config.id, userVerification: "required" });
  const binding = randomBytes(32).toString("base64url");
  await db.passkeyChallenge.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  await db.passkeyChallenge.create({
    data: {
      id: digest(binding),
      gymId: gym?.id ?? null,
      userId: d.kind === "REGISTER" ? ctx!.user.id : null,
      sessionId: d.kind === "REGISTER" ? ctx!.sessionId : null,
      challenge: options.challenge,
      kind: d.kind,
      name: d.name,
      expiresAt: new Date(Date.now() + 5 * 60000),
    },
  });
  return { binding, options };
}
export async function finishPasskey(binding: string, response: unknown, ctx?: AuthContext) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(binding)) throw invalid();
  const db = getDb(),
    config = rp();
  // Consume before cryptographic verification: a failed/replayed ceremony cannot be retried.
  const challenge = await db.$transaction(async (tx) => {
    const row = await tx.passkeyChallenge.findUnique({ where: { id: digest(binding) } });
    if (!row || row.expiresAt < new Date() || !(await tx.passkeyChallenge.deleteMany({ where: { id: row.id } })).count)
      throw invalid();
    return row;
  });
  if (challenge.kind === "REGISTER") {
    if (
      !ctx ||
      !challenge.gymId ||
      ctx.user.id !== challenge.userId ||
      ctx.gym.id !== challenge.gymId ||
      ctx.sessionId !== challenge.sessionId
    )
      throw invalid();
    const verification = await verifyRegistrationResponse({
      response: response as RegistrationResponseJSON,
      expectedChallenge: challenge.challenge,
      expectedOrigin: config.origin,
      expectedRPID: config.id,
      requireUserVerification: true,
    });
    if (!verification.verified) throw invalid();
    const credential = verification.registrationInfo.credential;
    await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id=${ctx.user.id} AND "gymId"=${ctx.gym.id} FOR UPDATE`;
      if (
        !(await tx.session.findFirst({
          where: {
            id: ctx.sessionId,
            gymId: ctx.gym.id,
            userId: ctx.user.id,
            expiresAt: { gt: new Date() },
            user: { isActive: true },
            gym: { isActive: true, OR: [{ licenseUntil: null }, { licenseUntil: { gt: new Date() } }] },
          },
        }))
      )
        throw invalid();
      if ((await tx.passkey.count({ where: { gymId: ctx.gym.id, userId: ctx.user.id } })) >= 10) throw invalid();
      await tx.passkey.create({
        data: {
          id: credential.id,
          gymId: ctx.gym.id,
          userId: ctx.user.id,
          name: challenge.name,
          publicKey: new Uint8Array(credential.publicKey),
          counter: BigInt(credential.counter),
        },
      });
      await tx.auditLog.create({
        data: {
          gymId: ctx.gym.id,
          actorId: ctx.user.id,
          action: "PASSKEY_REGISTERED",
          entity: "User",
          entityId: ctx.user.id,
        },
      });
      await tx.loginAttempt.deleteMany({ where: { key: digest(`passkey:${ctx.gym.id}:${ctx.user.id}`) } });
    });
    return null;
  }
  const r = response as AuthenticationResponseJSON;
  const key = await db.passkey.findFirst({
    where: { id: z.string().max(2048).parse(r.id) },
    include: { user: { select: { isActive: true, gym: { select: { isActive: true, licenseUntil: true } } } } },
  });
  if (!key || !key.user.isActive || !gymAvailable(key.user.gym)) throw invalid();
  if (r.response.userHandle && r.response.userHandle !== Buffer.from(key.userId).toString("base64url")) throw invalid();
  const verification = await verifyAuthenticationResponse({
    response: r,
    expectedChallenge: challenge.challenge,
    expectedOrigin: config.origin,
    expectedRPID: config.id,
    requireUserVerification: true,
    credential: { id: key.id, publicKey: new Uint8Array(key.publicKey), counter: Number(key.counter) },
  });
  if (!verification.verified) throw invalid();
  const session = createSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id=${key.userId} AND "gymId"=${key.gymId} FOR UPDATE`;
    const user = await tx.user.findFirst({
      where: {
        id: key.userId,
        gymId: key.gymId,
        isActive: true,
        gym: { isActive: true, OR: [{ licenseUntil: null }, { licenseUntil: { gt: new Date() } }] },
      },
    });
    if (!user) throw invalid();
    const updated = await tx.passkey.updateMany({
      where: { id: key.id, gymId: key.gymId, userId: key.userId, counter: key.counter },
      data: { counter: BigInt(verification.authenticationInfo.newCounter) },
    });
    if (!updated.count) throw invalid();
    await tx.session.create({
      data: { gymId: key.gymId, userId: key.userId, tokenHash: session.tokenHash, expiresAt },
    });
    await tx.auditLog.create({
      data: { gymId: key.gymId, actorId: key.userId, action: "PASSKEY_LOGIN", entity: "User", entityId: key.userId },
    });
  });
  return { token: session.token, expiresAt };
}
export async function revokePasskey(ctx: AuthContext, id: string) {
  z.string().min(1).max(2048).parse(id);
  await getDb().$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id=${ctx.user.id} AND "gymId"=${ctx.gym.id} FOR UPDATE`;
    if (!(await tx.passkey.deleteMany({ where: { id, gymId: ctx.gym.id, userId: ctx.user.id } })).count)
      throw invalid();
    await tx.session.deleteMany({ where: { gymId: ctx.gym.id, userId: ctx.user.id, id: { not: ctx.sessionId } } });
    await tx.auditLog.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: "PASSKEY_REVOKED",
        entity: "User",
        entityId: ctx.user.id,
      },
    });
  });
}

/** Llaves de rostro o huella del usuario actual, las más recientes primero. */
export function listOwnPasskeys(ctx: AuthContext) {
  return getDb().passkey.findMany({
    where: { gymId: ctx.gym.id, userId: ctx.user.id },
    select: { id: true, name: true, createdAt: true },
    orderBy: { createdAt: "desc" },
  });
}
