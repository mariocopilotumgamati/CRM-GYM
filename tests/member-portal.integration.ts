import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { test } from "node:test";
import type { AuthContext } from "../src/lib/auth/types";
import { todayGuatemala } from "../src/lib/membership-rules";

const testUrl = process.env.TEST_DATABASE_URL;

function localGuatemalaTime(value: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Guatemala",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(value);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}

test(
  "PostgreSQL: member portal credentials, routines, concurrent class capacity and attendance",
  { skip: !testUrl },
  async () => {
    assert.match(new URL(testUrl!).pathname, /test/i, "TEST_DATABASE_URL debe apuntar a una base dedicada de pruebas.");
    process.env.DATABASE_URL = testUrl;
    const { getDb } = await import("../src/lib/db");
    const {
      assignTrainingRoutine,
      authenticateMemberPortal,
      cancelGroupClassReservation,
      changeMemberPortalPassword,
      createGroupClass,
      getMemberRoutines,
      provisionMemberPortalAccount,
      recordClassAttendance,
      recordRoutineProgress,
      reserveGroupClass,
      resolveMemberPortalSession,
    } = await import("../src/services/member-portal");
    const { verifyPassword } = await import("../src/lib/security/password");
    const db = getDb();
    const suffix = randomBytes(6).toString("hex");
    const gymA = await db.gym.create({ data: { slug: `member-a-${suffix}`, name: "Portal Gym A" } });
    const gymB = await db.gym.create({ data: { slug: `member-b-${suffix}`, name: "Portal Gym B" } });
    const actorHash = `scrypt$32768$8$3$${"0".repeat(32)}$${"0".repeat(128)}`;
    const staffA = await db.user.create({
      data: {
        gymId: gymA.id,
        email: `member-staff-${suffix}@example.test`,
        name: "Portal Staff A",
        role: "STAFF",
        passwordHash: actorHash,
      },
    });
    const staffB = await db.user.create({
      data: {
        gymId: gymB.id,
        email: `member-staff-b-${suffix}@example.test`,
        name: "Portal Staff B",
        role: "STAFF",
        passwordHash: actorHash,
      },
    });
    const staffContext: AuthContext = {
      sessionId: randomUUID(),
      gym: { id: gymA.id, name: gymA.name, slug: gymA.slug },
      user: { id: staffA.id, name: staffA.name, email: staffA.email, role: "STAFF" },
    };
    const staffContextB: AuthContext = {
      sessionId: randomUUID(),
      gym: { id: gymB.id, name: gymB.name, slug: gymB.slug },
      user: { id: staffB.id, name: staffB.name, email: staffB.email, role: "STAFF" },
    };
    const customers = await Promise.all(
      ["A", "B"].map((label) =>
        db.customer.create({
          data: {
            gymId: gymA.id,
            code: `P${label}${suffix}`.toUpperCase(),
            firstName: `Portal ${label}`,
            lastName: "Member",
            phone: "55551234",
          },
        }),
      ),
    );
    const customerA = customers[0]!;
    const customerB = customers[1]!;
    await db.customer.create({
      data: {
        gymId: gymB.id,
        code: `PX${suffix}`.toUpperCase(),
        firstName: "Foreign",
        lastName: "Member",
        phone: "55551234",
      },
    });
    const plan = await db.membershipPlan.create({
      data: { gymId: gymA.id, name: `Portal ${suffix}`, durationDays: 30, price: "50.00" },
    });
    const today = new Date(`${todayGuatemala()}T00:00:00.000Z`);
    await Promise.all(
      [customerA, customerB].map((customer) =>
        db.membership.create({
          data: {
            gymId: gymA.id,
            customerId: customer.id,
            planId: plan.id,
            planName: plan.name,
            startDate: today,
            endDate: new Date(today.getTime() + 29 * 86400000),
            appliedPrice: plan.price,
            status: "ACTIVE",
            requestKey: randomUUID(),
          },
        }),
      ),
    );
    const loginKeys = [customerA, customerB].map((customer) =>
      createHash("sha256").update(`member\0${gymA.slug}\0${customer.code}`).digest("hex"),
    );

    try {
      const firstProvision = await provisionMemberPortalAccount(staffContext, { customerId: customerA.id });
      const secondProvision = await provisionMemberPortalAccount(staffContext, { customerId: customerB.id });
      const accounts = await db.memberPortalAccount.findMany({
        where: { gymId: gymA.id },
        select: { id: true, customerId: true, passwordHash: true, mustChangePassword: true },
      });
      assert.ok(
        accounts.every(
          (account) =>
            account.passwordHash !== firstProvision.temporaryPassword &&
            account.passwordHash !== secondProvision.temporaryPassword,
        ),
      );
      assert.ok(accounts.every((account) => account.mustChangePassword));
      const storedA = await db.memberPortalAccount.findFirst({
        where: { customer: { code: customerA.code, gym: { slug: gymA.slug } } },
        include: { customer: true, gym: true },
      });
      assert.ok(storedA, "La cuenta se debe poder localizar por gimnasio y código.");
      assert.equal(storedA.customer.isActive, true);
      assert.equal(storedA.gym.isActive, true);
      assert.equal(
        await verifyPassword(firstProvision.temporaryPassword, storedA.passwordHash),
        true,
        "La contraseña temporal debe coincidir con el hash.",
      );
      await assert.rejects(
        authenticateMemberPortal({ gymSlug: gymA.slug, customerCode: customerA.code, password: "incorrect" }),
      );

      const loginA = await authenticateMemberPortal({
        gymSlug: gymA.slug,
        customerCode: customerA.code,
        password: firstProvision.temporaryPassword,
      });
      const loginB = await authenticateMemberPortal({
        gymSlug: gymA.slug,
        customerCode: customerB.code,
        password: secondProvision.temporaryPassword,
      });
      const sessionA = await resolveMemberPortalSession(loginA.token);
      const sessionB = await resolveMemberPortalSession(loginB.token);
      assert.ok(sessionA?.mustChangePassword && sessionB?.mustChangePassword);
      await changeMemberPortalPassword(sessionA!, {
        currentPassword: firstProvision.temporaryPassword,
        newPassword: "Socio seguro 2026 A!",
      });
      await changeMemberPortalPassword(sessionB!, {
        currentPassword: secondProvision.temporaryPassword,
        newPassword: "Socio seguro 2026 B!",
      });
      const memberA = await resolveMemberPortalSession(loginA.token);
      const memberB = await resolveMemberPortalSession(loginB.token);
      assert.equal(memberA?.mustChangePassword, false);
      assert.equal(memberB?.mustChangePassword, false);

      const todayWeekday = new Date(`${todayGuatemala()}T00:00:00.000Z`).getUTCDay() || 7;
      const routineId = await assignTrainingRoutine(staffContext, {
        customerId: customerA.id,
        requestKey: randomUUID(),
        name: "Rutina de prueba",
        notes: "",
        exercises: [
          { dayOfWeek: todayWeekday, name: "Sentadilla", sets: 3, reps: "8-10", restSeconds: 60, instructions: "" },
        ],
      });
      const routine = (await getMemberRoutines(memberA!))[0]!;
      assert.equal(routine.id, routineId);
      const exercise = routine.exercises[0]!;
      const progressKey = randomUUID();
      const progressId = await recordRoutineProgress(memberA!, {
        requestKey: progressKey,
        routineId,
        exerciseId: exercise.id,
        setsCompleted: 3,
        repsCompleted: 10,
        weightKg: "20.50",
        note: "Sesión de prueba",
      });
      assert.equal(
        await recordRoutineProgress(memberA!, {
          requestKey: progressKey,
          routineId,
          exerciseId: exercise.id,
          setsCompleted: 3,
          repsCompleted: 10,
          weightKg: "20.50",
          note: "Sesión de prueba",
        }),
        progressId,
      );
      const replacementRoutineId = await assignTrainingRoutine(staffContext, {
        customerId: customerA.id,
        requestKey: randomUUID(),
        name: "Rutina renovada",
        notes: "",
        exercises: [
          { dayOfWeek: todayWeekday, name: "Press banca", sets: 4, reps: "8", restSeconds: 90, instructions: "" },
        ],
      });
      assert.equal(
        await db.trainingRoutine.count({ where: { gymId: gymA.id, customerId: customerA.id, isActive: true } }),
        1,
      );
      assert.equal((await db.trainingRoutine.findUniqueOrThrow({ where: { id: routineId } })).isActive, false);
      assert.equal(
        (await db.trainingRoutine.findUniqueOrThrow({ where: { id: replacementRoutineId } })).isActive,
        true,
      );
      assert.equal(await db.routineProgress.count({ where: { gymId: gymA.id, customerId: customerA.id } }), 1);
      await assert.rejects(
        recordRoutineProgress(memberB!, {
          requestKey: randomUUID(),
          routineId,
          exerciseId: exercise.id,
          setsCompleted: 3,
          repsCompleted: 10,
          weightKg: "",
          note: "",
        }),
      );

      const start = localGuatemalaTime(new Date(Date.now() + 24 * 60 * 60 * 1000));
      const end = localGuatemalaTime(new Date(Date.now() + 24 * 60 * 60 * 1000 + 60 * 60 * 1000));
      const classId = await createGroupClass(staffContext, {
        requestKey: randomUUID(),
        name: "Funcional",
        description: "",
        coachName: "Coach",
        startsAt: start,
        endsAt: end,
        capacity: 1,
      });
      const results = await Promise.allSettled([
        reserveGroupClass(memberA!, { classId, requestKey: randomUUID() }),
        reserveGroupClass(memberB!, { classId, requestKey: randomUUID() }),
      ]);
      assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
      assert.equal(await db.classReservation.count({ where: { gymId: gymA.id, classId, status: "BOOKED" } }), 1);
      const winnerIndex = results[0]?.status === "fulfilled" ? 0 : 1;
      const winner = winnerIndex === 0 ? memberA! : memberB!;
      const winnerReservationId = (results[winnerIndex] as PromiseFulfilledResult<string>).value;
      await assert.rejects(reserveGroupClass(winner, { classId, requestKey: randomUUID() }));
      await cancelGroupClassReservation(winner, { reservationId: winnerReservationId, requestKey: randomUUID() });
      await cancelGroupClassReservation(winner, { reservationId: winnerReservationId, requestKey: randomUUID() });
      const rebookedId = await reserveGroupClass(winner, { classId, requestKey: randomUUID() });
      await db.groupClass.update({
        where: { id: classId },
        data: { startsAt: new Date(Date.now() - 60_000), endsAt: new Date(Date.now() + 30 * 60_000) },
      });
      await recordClassAttendance(staffContext, { reservationId: rebookedId, attendance: "ATTENDED" });
      assert.equal((await db.classReservation.findUniqueOrThrow({ where: { id: rebookedId } })).status, "ATTENDED");
      await assert.rejects(recordClassAttendance(staffContext, { reservationId: rebookedId, attendance: "ATTENDED" }));

      const foreignClass = await createGroupClass(staffContextB, {
        requestKey: randomUUID(),
        name: "Yoga",
        description: "",
        coachName: "Coach B",
        startsAt: start,
        endsAt: end,
        capacity: 1,
      });
      await assert.rejects(reserveGroupClass(memberA!, { classId: foreignClass, requestKey: randomUUID() }));

      const reset = await provisionMemberPortalAccount(staffContext, { customerId: customerA.id });
      assert.equal(await resolveMemberPortalSession(loginA.token), null);
      assert.ok(reset.temporaryPassword.length >= 20);
      assert.equal(await db.auditLog.count({ where: { gymId: gymA.id, action: "MEMBER_PORTAL_CREDENTIAL_RESET" } }), 1);
    } finally {
      await db.$transaction(async (tx) => {
        await tx.memberPortalSession.deleteMany({ where: { gymId: { in: [gymA.id, gymB.id] } } });
        await tx.classReservation.deleteMany({ where: { gymId: { in: [gymA.id, gymB.id] } } });
        await tx.routineProgress.deleteMany({ where: { gymId: gymA.id } });
        await tx.trainingRoutine.deleteMany({ where: { gymId: gymA.id } });
        await tx.groupClass.deleteMany({ where: { gymId: { in: [gymA.id, gymB.id] } } });
        await tx.memberPortalAccount.deleteMany({ where: { gymId: { in: [gymA.id, gymB.id] } } });
        await tx.membership.deleteMany({ where: { gymId: gymA.id } });
        await tx.membershipPlan.deleteMany({ where: { gymId: gymA.id } });
        await tx.auditLog.deleteMany({ where: { gymId: { in: [gymA.id, gymB.id] } } });
        await tx.customer.deleteMany({ where: { gymId: { in: [gymA.id, gymB.id] } } });
        await tx.user.deleteMany({ where: { gymId: { in: [gymA.id, gymB.id] } } });
        await tx.gym.deleteMany({ where: { id: { in: [gymA.id, gymB.id] } } });
        await tx.loginAttempt.deleteMany({ where: { key: { in: loginKeys } } });
      });
      await db.$disconnect();
    }
  },
);
