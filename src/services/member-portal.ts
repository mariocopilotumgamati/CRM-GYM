import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { GYM_ACCESS_SELECT, gymAvailable } from "@/lib/license";
import { civilDate, todayGuatemala } from "@/lib/membership-rules";
import { DUMMY_PASSWORD_HASH, hashPassword, verifyPassword } from "@/lib/security/password";
import { reserveLoginAttempt } from "@/lib/auth/service";
import { createSessionToken, hashSessionToken, isSessionToken } from "@/lib/auth/tokens";
import type { AuthContext } from "@/lib/auth/types";

const SESSION_DURATION_MS = 30 * 24 * 60 * 60 * 1000;
const passwordSchema = z.string().min(12).max(128);
const loginSchema = z.object({
  gymSlug: z.string().trim().toLowerCase().min(1).max(80),
  customerCode: z.string().trim().toUpperCase().min(1).max(30),
  password: z.string().min(1).max(128),
});

export type MemberPortalContext = {
  sessionId: string;
  accountId: string;
  accountVersion: number;
  mustChangePassword: boolean;
  gym: { id: string; name: string; slug: string };
  customer: { id: string; code: string; firstName: string; lastName: string };
};

function passwordAttemptKey(gymSlug: string, customerCode: string) {
  return createHash("sha256").update(`member\0${gymSlug}\0${customerCode}`).digest("hex");
}

function fingerprint(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

export async function provisionMemberPortalAccount(ctx: AuthContext, input: unknown) {
  const data = z.object({ customerId: z.string().min(1) }).parse(input);
  const temporaryPassword = randomBytes(18).toString("base64url");
  const passwordHash = await hashPassword(temporaryPassword);
  const db = getDb();

  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Customer" WHERE id = ${data.customerId} AND "gymId" = ${ctx.gym.id} AND "isActive" = true FOR UPDATE`;
    const customer = await tx.customer.findFirst({
      where: { id: data.customerId, gymId: ctx.gym.id, isActive: true },
      select: { id: true },
    });
    if (!customer) throw new AppError("CUSTOMER_NOT_AVAILABLE", "El cliente no existe o está archivado.", 404);
    const existing = await tx.memberPortalAccount.findUnique({
      where: { customerId_gymId: { customerId: customer.id, gymId: ctx.gym.id } },
    });
    if (existing) {
      await tx.memberPortalAccount.update({
        where: { id: existing.id },
        data: { passwordHash, mustChangePassword: true, isActive: true, version: { increment: 1 } },
      });
      await tx.memberPortalSession.deleteMany({ where: { accountId: existing.id, gymId: ctx.gym.id } });
    } else {
      await tx.memberPortalAccount.create({
        data: { gymId: ctx.gym.id, customerId: customer.id, passwordHash },
      });
    }
    await tx.auditLog.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: existing ? "MEMBER_PORTAL_CREDENTIAL_RESET" : "MEMBER_PORTAL_ACCOUNT_CREATED",
        entity: "Customer",
        entityId: customer.id,
      },
    });
  });
  return { customerId: data.customerId, temporaryPassword };
}

export async function authenticateMemberPortal(input: unknown) {
  const data = loginSchema.parse(input);
  const key = passwordAttemptKey(data.gymSlug, data.customerCode);
  if (!(await reserveLoginAttempt(key))) {
    throw new AppError("TOO_MANY_ATTEMPTS", "Demasiados intentos. Espera 15 minutos antes de volver a intentar.", 429);
  }
  const db = getDb();
  const account = await db.memberPortalAccount.findFirst({
    where: { customer: { code: data.customerCode, gym: { slug: data.gymSlug } } },
    include: { customer: true, gym: { select: GYM_ACCESS_SELECT } },
  });
  const valid = await verifyPassword(data.password, account?.passwordHash ?? DUMMY_PASSWORD_HASH);
  if (!valid || !account || !account.isActive || !account.customer.isActive || !gymAvailable(account.gym)) {
    throw new AppError("INVALID_MEMBER_CREDENTIALS", "Revisa el gimnasio, código de cliente y contraseña.", 400);
  }

  const { token, tokenHash } = createSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "MemberPortalAccount" WHERE id = ${account.id} AND "gymId" = ${account.gymId} FOR UPDATE`;
    const current = await tx.memberPortalAccount.findUnique({
      where: { id: account.id },
      include: { customer: true, gym: { select: GYM_ACCESS_SELECT } },
    });
    if (
      !current ||
      current.version !== account.version ||
      current.passwordHash !== account.passwordHash ||
      !current.isActive ||
      !current.customer.isActive ||
      !gymAvailable(current.gym)
    ) {
      throw new AppError("INVALID_MEMBER_CREDENTIALS", "Revisa el gimnasio, código de cliente y contraseña.", 400);
    }
    await tx.memberPortalSession.deleteMany({
      where: { accountId: account.id, gymId: account.gymId, expiresAt: { lte: new Date() } },
    });
    await tx.memberPortalSession.create({
      data: { gymId: account.gymId, accountId: account.id, accountVersion: account.version, tokenHash, expiresAt },
    });
    await tx.loginAttempt.deleteMany({ where: { key } });
  });
  return { token, expiresAt };
}

export async function resolveMemberPortalSession(token: string): Promise<MemberPortalContext | null> {
  if (!isSessionToken(token)) return null;
  const session = await getDb().memberPortalSession.findUnique({
    where: { tokenHash: hashSessionToken(token) },
    include: { account: { include: { customer: true, gym: { select: GYM_ACCESS_SELECT } } } },
  });
  if (
    !session ||
    session.expiresAt.getTime() <= Date.now() ||
    !session.account.isActive ||
    session.account.version !== session.accountVersion ||
    !session.account.customer.isActive ||
    !gymAvailable(session.account.gym)
  )
    return null;
  return {
    sessionId: session.id,
    accountId: session.account.id,
    accountVersion: session.account.version,
    mustChangePassword: session.account.mustChangePassword,
    gym: { id: session.account.gym.id, name: session.account.gym.name, slug: session.account.gym.slug },
    customer: {
      id: session.account.customer.id,
      code: session.account.customer.code,
      firstName: session.account.customer.firstName,
      lastName: session.account.customer.lastName,
    },
  };
}

export async function revokeMemberPortalSession(token: string) {
  if (!isSessionToken(token)) return;
  await getDb().memberPortalSession.deleteMany({ where: { tokenHash: hashSessionToken(token) } });
}

export async function changeMemberPortalPassword(ctx: MemberPortalContext, input: unknown) {
  const data = z.object({ currentPassword: z.string().min(1).max(128), newPassword: passwordSchema }).parse(input);
  const db = getDb();
  const account = await db.memberPortalAccount.findFirst({ where: { id: ctx.accountId, gymId: ctx.gym.id } });
  if (
    !account ||
    account.version !== ctx.accountVersion ||
    !(await verifyPassword(data.currentPassword, account.passwordHash))
  ) {
    throw new AppError("INVALID_PASSWORD", "La contraseña actual no es correcta.", 400);
  }
  if (await verifyPassword(data.newPassword, account.passwordHash)) {
    throw new AppError("PASSWORD_UNCHANGED", "La nueva contraseña debe ser diferente.", 400);
  }
  const passwordHash = await hashPassword(data.newPassword);
  await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "MemberPortalAccount" WHERE id = ${ctx.accountId} AND "gymId" = ${ctx.gym.id} FOR UPDATE`;
    const current = await tx.memberPortalAccount.findFirst({ where: { id: ctx.accountId, gymId: ctx.gym.id } });
    if (
      !current ||
      current.version !== ctx.accountVersion ||
      current.passwordHash !== account.passwordHash ||
      !current.isActive
    ) {
      throw new AppError("CONFLICT", "La cuenta cambió. Inicia sesión de nuevo.", 409);
    }
    const version = current.version + 1;
    await tx.memberPortalAccount.update({
      where: { id: current.id },
      data: { passwordHash, mustChangePassword: false, version },
    });
    const sessionUpdate = await tx.memberPortalSession.updateMany({
      where: {
        id: ctx.sessionId,
        gymId: ctx.gym.id,
        accountId: ctx.accountId,
        accountVersion: ctx.accountVersion,
        expiresAt: { gt: new Date() },
      },
      data: { accountVersion: version },
    });
    if (sessionUpdate.count !== 1)
      throw new AppError("UNAUTHENTICATED", "La sesión expiró. Inicia sesión de nuevo.", 401);
    await tx.memberPortalSession.deleteMany({
      where: { accountId: ctx.accountId, gymId: ctx.gym.id, id: { not: ctx.sessionId } },
    });
    await tx.auditLog.create({
      data: {
        gymId: ctx.gym.id,
        action: "MEMBER_PORTAL_PASSWORD_CHANGED",
        entity: "MemberPortalAccount",
        entityId: ctx.accountId,
      },
    });
  });
}

const routineSchema = z.object({
  customerId: z.string().min(1),
  requestKey: z.string().uuid(),
  name: z.string().trim().min(1).max(100),
  notes: z.string().trim().max(1000).default(""),
  exercises: z
    .array(
      z.object({
        dayOfWeek: z.coerce.number().int().min(1).max(7),
        name: z.string().trim().min(1).max(100),
        sets: z.coerce.number().int().min(1).max(50),
        reps: z.string().trim().min(1).max(40),
        restSeconds: z.coerce.number().int().min(0).max(3600),
        instructions: z.string().trim().max(500).default(""),
      }),
    )
    .min(1)
    .max(80),
});

export async function assignTrainingRoutine(ctx: AuthContext, input: unknown) {
  const data = routineSchema.parse(input);
  const requestFingerprint = fingerprint(data);
  const customerLockKey = `${ctx.gym.id}:${data.customerId}`;
  return getDb().$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${data.requestKey}, 0))`;
    const old = await tx.trainingRoutine.findUnique({ where: { requestKey: data.requestKey } });
    if (old) {
      if (
        old.gymId !== ctx.gym.id ||
        old.customerId !== data.customerId ||
        old.createdById !== ctx.user.id ||
        old.requestFingerprint !== requestFingerprint
      ) {
        throw new AppError("IDEMPOTENCY_CONFLICT", "La solicitud ya fue usada para otra rutina.", 409);
      }
      return old.id;
    }
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${customerLockKey}, 0))`;
    const customer = await tx.customer.findFirst({
      where: { id: data.customerId, gymId: ctx.gym.id, isActive: true },
      select: { id: true },
    });
    if (!customer) throw new AppError("CUSTOMER_NOT_AVAILABLE", "El cliente no existe o está archivado.", 404);
    await tx.trainingRoutine.updateMany({
      where: { gymId: ctx.gym.id, customerId: customer.id, isActive: true },
      data: { isActive: false },
    });
    const routine = await tx.trainingRoutine.create({
      data: {
        gymId: ctx.gym.id,
        customerId: customer.id,
        createdById: ctx.user.id,
        requestKey: data.requestKey,
        requestFingerprint,
        name: data.name,
        notes: data.notes,
        exercises: {
          create: data.exercises.map((exercise, index) => ({
            ...exercise,
            position: data.exercises.slice(0, index).filter((previous) => previous.dayOfWeek === exercise.dayOfWeek)
              .length,
          })),
        },
      },
    });
    await tx.auditLog.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: "TRAINING_ROUTINE_ASSIGNED",
        entity: "TrainingRoutine",
        entityId: routine.id,
      },
    });
    return routine.id;
  });
}

export async function recordRoutineProgress(ctx: MemberPortalContext, input: unknown) {
  const data = z
    .object({
      requestKey: z.string().uuid(),
      routineId: z.string().min(1),
      exerciseId: z.string().min(1),
      setsCompleted: z.coerce.number().int().min(1).max(50),
      repsCompleted: z.coerce.number().int().min(1).max(1000),
      weightKg: z.union([z.literal(""), z.string().regex(/^\d{1,5}(\.\d{1,2})?$/)]).default(""),
      note: z.string().trim().max(500).default(""),
    })
    .parse(input);
  const weight = data.weightKg === "" ? null : data.weightKg;
  const requestFingerprint = fingerprint({ ...data, weightKg: weight });
  return getDb().$transaction(async (tx) => {
    const session = await tx.memberPortalSession.findFirst({
      where: {
        id: ctx.sessionId,
        gymId: ctx.gym.id,
        accountId: ctx.accountId,
        accountVersion: ctx.accountVersion,
        expiresAt: { gt: new Date() },
        account: { isActive: true, mustChangePassword: false, customer: { isActive: true } },
      },
      select: { id: true },
    });
    if (!session) throw new AppError("UNAUTHENTICATED", "Inicia sesión de nuevo para continuar.", 401);
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${data.requestKey}, 0))`;
    const old = await tx.routineProgress.findUnique({ where: { requestKey: data.requestKey } });
    if (old) {
      if (
        old.gymId !== ctx.gym.id ||
        old.customerId !== ctx.customer.id ||
        old.requestFingerprint !== requestFingerprint
      ) {
        throw new AppError("IDEMPOTENCY_CONFLICT", "La solicitud ya fue usada para otro avance.", 409);
      }
      return old.id;
    }
    const exercise = await tx.routineExercise.findFirst({
      where: {
        id: data.exerciseId,
        gymId: ctx.gym.id,
        routineId: data.routineId,
        routine: { customerId: ctx.customer.id, isActive: true },
      },
      select: { id: true },
    });
    if (!exercise)
      throw new AppError("EXERCISE_NOT_AVAILABLE", "El ejercicio no pertenece a una rutina activa de tu cuenta.", 404);
    const progress = await tx.routineProgress.create({
      data: {
        gymId: ctx.gym.id,
        customerId: ctx.customer.id,
        routineId: data.routineId,
        exerciseId: exercise.id,
        requestKey: data.requestKey,
        requestFingerprint,
        setsCompleted: data.setsCompleted,
        repsCompleted: data.repsCompleted,
        weightKg: weight,
        note: data.note,
      },
    });
    return progress.id;
  });
}

export async function getMemberRoutines(ctx: MemberPortalContext) {
  return getDb().trainingRoutine.findMany({
    where: { gymId: ctx.gym.id, customerId: ctx.customer.id, isActive: true },
    orderBy: { createdAt: "desc" },
    take: 20,
    include: {
      exercises: {
        orderBy: [{ dayOfWeek: "asc" }, { position: "asc" }],
        include: {
          progress: {
            where: { gymId: ctx.gym.id, customerId: ctx.customer.id },
            orderBy: { performedAt: "desc" },
            take: 3,
          },
        },
      },
    },
  });
}

const classLocalTime = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
  .refine((value) => {
    const [hour, minute] = value.slice(11).split(":").map(Number);
    return (
      civilDate.safeParse(value.slice(0, 10)).success && hour! >= 0 && hour! <= 23 && minute! >= 0 && minute! <= 59
    );
  });
const classSchema = z.object({
  requestKey: z.string().uuid(),
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(500).default(""),
  coachName: z.string().trim().min(1).max(120),
  startsAt: classLocalTime,
  endsAt: classLocalTime,
  capacity: z.coerce.number().int().min(1).max(10000),
});

function parseGuatemalaDateTime(value: string) {
  const date = new Date(`${value}:00-06:00`);
  if (!Number.isFinite(date.getTime()))
    throw new AppError("INVALID_CLASS_TIME", "La fecha y hora de la clase no son válidas.", 400);
  return date;
}

export async function createGroupClass(ctx: AuthContext, input: unknown) {
  const data = classSchema.parse(input);
  const startsAt = parseGuatemalaDateTime(data.startsAt);
  const endsAt = parseGuatemalaDateTime(data.endsAt);
  const requestFingerprint = fingerprint(data);
  return getDb().$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${data.requestKey}, 0))`;
    const old = await tx.groupClass.findUnique({ where: { requestKey: data.requestKey } });
    if (old) {
      if (old.gymId !== ctx.gym.id || old.requestFingerprint !== requestFingerprint)
        throw new AppError("IDEMPOTENCY_CONFLICT", "La solicitud ya fue usada para otra clase.", 409);
      return old.id;
    }
    if (startsAt <= new Date() || endsAt <= startsAt)
      throw new AppError(
        "INVALID_CLASS_TIME",
        "La clase debe iniciar en el futuro y terminar después de iniciar.",
        400,
      );
    const groupClass = await tx.groupClass.create({
      data: {
        gymId: ctx.gym.id,
        createdById: ctx.user.id,
        requestKey: data.requestKey,
        requestFingerprint,
        name: data.name,
        description: data.description,
        coachName: data.coachName,
        startsAt,
        endsAt,
        capacity: data.capacity,
      },
    });
    await tx.auditLog.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: "GROUP_CLASS_CREATED",
        entity: "GroupClass",
        entityId: groupClass.id,
      },
    });
    return groupClass.id;
  });
}

export async function reserveGroupClass(ctx: MemberPortalContext, input: unknown) {
  const data = z.object({ classId: z.string().min(1), requestKey: z.string().uuid() }).parse(input);
  const db = getDb();
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${data.requestKey}, 0))`;
    const portalSession = await tx.memberPortalSession.findFirst({
      where: {
        id: ctx.sessionId,
        gymId: ctx.gym.id,
        accountId: ctx.accountId,
        accountVersion: ctx.accountVersion,
        expiresAt: { gt: new Date() },
        account: { isActive: true, mustChangePassword: false, customer: { isActive: true } },
      },
      select: { id: true },
    });
    if (!portalSession) throw new AppError("UNAUTHENTICATED", "Inicia sesión de nuevo para continuar.", 401);
    const old = await tx.classReservation.findUnique({ where: { requestKey: data.requestKey } });
    if (old) {
      if (old.gymId !== ctx.gym.id || old.customerId !== ctx.customer.id || old.classId !== data.classId) {
        throw new AppError("IDEMPOTENCY_CONFLICT", "La solicitud ya fue usada para otra reserva.", 409);
      }
      return old.id;
    }
    await tx.$queryRaw`SELECT id FROM "GroupClass" WHERE id = ${data.classId} AND "gymId" = ${ctx.gym.id} AND "isActive" = true FOR UPDATE`;
    const groupClass = await tx.groupClass.findFirst({
      where: { id: data.classId, gymId: ctx.gym.id, isActive: true },
    });
    if (!groupClass || groupClass.startsAt <= new Date())
      throw new AppError("CLASS_NOT_AVAILABLE", "La clase no está disponible para reserva.", 404);

    const today = todayGuatemala();
    const activeMembership = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM "Membership"
      WHERE "gymId" = ${ctx.gym.id} AND "customerId" = ${ctx.customer.id}
        AND status = 'ACTIVE' AND "startDate" <= ${today}::date AND "endDate" >= ${today}::date
      FOR SHARE
    `;
    if (!activeMembership)
      throw new AppError("ACTIVE_MEMBERSHIP_REQUIRED", "Necesitas una membresía vigente para reservar una clase.", 403);
    const occupied = await tx.classReservation.count({
      where: { gymId: ctx.gym.id, classId: groupClass.id, status: { not: "CANCELLED" } },
    });
    if (occupied >= groupClass.capacity) throw new AppError("CLASS_FULL", "La clase ya no tiene cupo disponible.", 409);
    const existingForCustomer = await tx.classReservation.findFirst({
      where: { gymId: ctx.gym.id, classId: groupClass.id, customerId: ctx.customer.id, status: { not: "CANCELLED" } },
      select: { id: true },
    });
    if (existingForCustomer) throw new AppError("ALREADY_RESERVED", "Ya tienes una reserva para esta clase.", 409);
    const reservation = await tx.classReservation.create({
      data: { gymId: ctx.gym.id, classId: groupClass.id, customerId: ctx.customer.id, requestKey: data.requestKey },
    });
    return reservation.id;
  });
}

export async function cancelGroupClassReservation(ctx: MemberPortalContext, input: unknown) {
  const data = z.object({ reservationId: z.string().min(1), requestKey: z.string().uuid() }).parse(input);
  const db = getDb();
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${data.requestKey}, 0))`;
    const portalSession = await tx.memberPortalSession.findFirst({
      where: {
        id: ctx.sessionId,
        gymId: ctx.gym.id,
        accountId: ctx.accountId,
        accountVersion: ctx.accountVersion,
        expiresAt: { gt: new Date() },
        account: { isActive: true, mustChangePassword: false, customer: { isActive: true } },
      },
      select: { id: true },
    });
    if (!portalSession) throw new AppError("UNAUTHENTICATED", "Inicia sesión de nuevo para continuar.", 401);
    const reservation = await tx.classReservation.findFirst({
      where: { id: data.reservationId, gymId: ctx.gym.id, customerId: ctx.customer.id },
      include: { groupClass: true },
    });
    if (reservation?.status === "CANCELLED") return reservation.id;
    if (!reservation || reservation.status !== "BOOKED" || reservation.groupClass.startsAt <= new Date())
      throw new AppError("RESERVATION_NOT_CANCELLABLE", "La reserva ya no se puede cancelar.", 409);
    await tx.$queryRaw`SELECT id FROM "GroupClass" WHERE id = ${reservation.classId} AND "gymId" = ${ctx.gym.id} FOR UPDATE`;
    const current = await tx.classReservation.findFirst({
      where: { id: reservation.id, gymId: ctx.gym.id, customerId: ctx.customer.id, status: "BOOKED" },
      include: { groupClass: true },
    });
    if (!current || current.groupClass.startsAt <= new Date())
      throw new AppError("RESERVATION_NOT_CANCELLABLE", "La reserva ya no se puede cancelar.", 409);
    await tx.classReservation.update({
      where: { id: current.id },
      data: { status: "CANCELLED", cancelledAt: new Date() },
    });
    return current.id;
  });
}

export async function recordClassAttendance(ctx: AuthContext, input: unknown) {
  const data = z.object({ reservationId: z.string().min(1), attendance: z.enum(["ATTENDED", "NO_SHOW"]) }).parse(input);
  if (!["ADMIN", "STAFF"].includes(ctx.user.role))
    throw new AppError("FORBIDDEN", "No tienes permiso para registrar asistencia.", 403);
  return getDb().$transaction(async (tx) => {
    const reservation = await tx.classReservation.findFirst({
      where: { id: data.reservationId, gymId: ctx.gym.id, status: "BOOKED" },
      include: { groupClass: true },
    });
    if (!reservation)
      throw new AppError("RESERVATION_NOT_AVAILABLE", "La reserva ya fue atendida, cancelada o no existe.", 404);
    await tx.$queryRaw`SELECT id FROM "GroupClass" WHERE id = ${reservation.classId} AND "gymId" = ${ctx.gym.id} FOR UPDATE`;
    const current = await tx.classReservation.findFirst({
      where: { id: reservation.id, gymId: ctx.gym.id, status: "BOOKED" },
      include: { groupClass: true },
    });
    const now = new Date();
    if (
      !current ||
      (data.attendance === "ATTENDED"
        ? now < current.groupClass.startsAt || now >= current.groupClass.endsAt
        : now < current.groupClass.endsAt)
    ) {
      throw new AppError(
        "ATTENDANCE_WINDOW",
        data.attendance === "ATTENDED"
          ? "La asistencia se registra durante la clase."
          : "La ausencia se registra después de finalizar la clase.",
        409,
      );
    }
    await tx.classReservation.update({
      where: { id: current.id },
      data:
        data.attendance === "ATTENDED"
          ? { status: "ATTENDED", checkedInAt: now, checkedInById: ctx.user.id }
          : { status: "NO_SHOW" },
    });
    await tx.auditLog.create({
      data: {
        gymId: ctx.gym.id,
        actorId: ctx.user.id,
        action: `GROUP_CLASS_${data.attendance}`,
        entity: "ClassReservation",
        entityId: current.id,
      },
    });
    return current.id;
  });
}

export async function listMemberClasses(ctx: MemberPortalContext, page = 1) {
  const db = getDb();
  const currentPage = z.number().int().min(1).max(10000).parse(page);
  const where = { gymId: ctx.gym.id, isActive: true, startsAt: { gt: new Date() } };
  const [classes, total] = await Promise.all([
    db.groupClass.findMany({
      where,
      orderBy: { startsAt: "asc" },
      skip: (currentPage - 1) * 25,
      take: 25,
      select: {
        id: true,
        name: true,
        description: true,
        coachName: true,
        startsAt: true,
        endsAt: true,
        capacity: true,
      },
    }),
    db.groupClass.count({ where }),
  ]);
  const classIds = classes.map((item) => item.id);
  const [counts, reservations] = await Promise.all([
    classIds.length
      ? db.classReservation.groupBy({
          by: ["classId"],
          where: { gymId: ctx.gym.id, classId: { in: classIds }, status: { not: "CANCELLED" } },
          _count: { _all: true },
        })
      : [],
    classIds.length
      ? db.classReservation.findMany({
          where: {
            gymId: ctx.gym.id,
            customerId: ctx.customer.id,
            classId: { in: classIds },
            status: { not: "CANCELLED" },
          },
          select: { id: true, classId: true, status: true },
        })
      : [],
  ]);
  const countByClass = new Map(counts.map((item) => [item.classId, item._count._all]));
  const reservationByClass = new Map(reservations.map((item) => [item.classId, item]));
  return {
    classes: classes.map((groupClass) => ({
      ...groupClass,
      occupied: countByClass.get(groupClass.id) ?? 0,
      reservation: reservationByClass.get(groupClass.id) ?? null,
    })),
    total,
    page: currentPage,
    pages: Math.max(1, Math.ceil(total / 25)),
  };
}

export async function listWorkspaceClasses(ctx: AuthContext) {
  const today = new Date(`${todayGuatemala()}T00:00:00.000Z`);
  return getDb().groupClass.findMany({
    where: { gymId: ctx.gym.id, startsAt: { gte: today } },
    orderBy: { startsAt: "asc" },
    take: 50,
    include: { _count: { select: { reservations: { where: { status: { not: "CANCELLED" } } } } } },
  });
}

export async function getClassRoster(ctx: AuthContext, classId: string, page: number) {
  const parsedPage = z.number().int().min(1).max(10000).parse(page);
  const groupClass = await getDb().groupClass.findFirst({
    where: { id: classId, gymId: ctx.gym.id },
    select: { id: true, name: true, startsAt: true, endsAt: true, capacity: true },
  });
  if (!groupClass) return null;
  const where = { gymId: ctx.gym.id, classId: groupClass.id, status: { not: "CANCELLED" as const } };
  const [total, reservations] = await Promise.all([
    getDb().classReservation.count({ where }),
    getDb().classReservation.findMany({
      where,
      orderBy: [{ bookedAt: "asc" }, { id: "asc" }],
      skip: (parsedPage - 1) * 25,
      take: 25,
      include: { customer: { select: { id: true, code: true, firstName: true, lastName: true } } },
    }),
  ]);
  return { groupClass, total, page: parsedPage, pages: Math.max(1, Math.ceil(total / 25)), reservations };
}
