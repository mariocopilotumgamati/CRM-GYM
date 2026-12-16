import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { Client } from "pg";
import { z } from "zod";

// El ejecutor conserva estas filas en su clúster desechable para verificar el respaldo.
test("retiros, cierre, permisos, idempotencia y concurrencia de caja", async (t) => {
  const url = new URL(process.env.TEST_DATABASE_URL!);
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.pathname, "/mastergym_test");
  assert.ok(
    process.env.DATABASE_URL === process.env.TEST_DATABASE_URL,
    "La aplicación debe usar la misma base aislada.",
  );
  const { getDb } = await import("../src/lib/db");
  const { openCash, addCashMovement, closeCash } = await import("../src/services/cash");
  const db = getDb();
  t.after(() => db.$disconnect());
  const gym = await db.gym.create({ data: { slug: `cash-${randomUUID()}`, name: "Caja de prueba" } });
  async function employee(role: "STAFF" | "ADMIN", tenant = gym) {
    const user = await db.user.create({
      data: { gymId: tenant.id, role, email: `${randomUUID()}@example.test`, name: "Prueba", passwordHash: "disabled" },
      select: { id: true, role: true, email: true, name: true },
    });
    return { gym: tenant, user, sessionId: "integration" };
  }
  const admin = await employee("ADMIN");
  const staff = await employee("STAFF");
  const second = await employee("ADMIN");
  const foreign = await employee(
    "ADMIN",
    await db.gym.create({ data: { slug: `cash-${randomUUID()}`, name: "Otro gimnasio" } }),
  );
  const shift = await openCash(staff, { opening: "10.00", requestKey: randomUUID() });
  const input = {
    cashShiftId: shift,
    type: "INCOME",
    amount: "2.50",
    reason: "Cambio de prueba",
    requestKey: randomUUID(),
  };
  const move = (overrides: Partial<typeof input> = {}) => addCashMovement(admin, { ...input, ...overrides });

  // Espera evidencia de PostgreSQL, no un retardo: cada operación debe estar
  // bloqueada en la misma clave antes de encolar la siguiente y liberar el turno.
  async function queued(operations: (() => Promise<string>)[]) {
    const blocker = new Client({ connectionString: process.env.TEST_DATABASE_URL });
    await blocker.connect();
    const pending: Promise<string>[] = [];
    try {
      await blocker.query("BEGIN");
      await blocker.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [gym.id]);
      for (const operation of operations) {
        const promise = operation();
        void promise.catch(() => undefined);
        pending.push(promise);
        const deadline = Date.now() + 3_000;
        let waiting = 0;
        do {
          const result = await blocker.query<{ count: number }>(`
            SELECT count(*)::int AS count FROM pg_locks waiting
            JOIN pg_locks held ON held.locktype = waiting.locktype
              AND held.database = waiting.database AND held.classid = waiting.classid
              AND held.objid = waiting.objid AND held.objsubid = waiting.objsubid
            WHERE held.pid = pg_backend_pid() AND held.locktype = 'advisory'
              AND held.granted AND NOT waiting.granted
          `);
          waiting = result.rows[0].count;
          if (waiting === pending.length) break;
          await new Promise<void>((resolve) => setImmediate(resolve));
        } while (Date.now() < deadline);
        assert.equal(waiting, pending.length, "La operación debe esperar el bloqueo transaccional del gimnasio");
      }
      await blocker.query("COMMIT");
      return await Promise.allSettled(pending);
    } finally {
      await blocker.query("ROLLBACK");
      await Promise.allSettled(pending);
      await blocker.end();
    }
  }

  await t.test("solo ADMIN del gimnasio puede registrar movimientos positivos", async () => {
    await assert.rejects(addCashMovement(staff, input), { code: "FORBIDDEN" });
    await assert.rejects(addCashMovement(foreign, input), { code: "CASH_CONFLICT" });
    await assert.rejects(closeCash(admin, { id: shift, counted: "10" }), { code: "CASH_CONFLICT" });
    await assert.rejects(closeCash(foreign, { id: shift, counted: "10" }), { code: "CASH_CONFLICT" });
    for (const amount of ["0", "0.00", "-1", "0.001"]) {
      for (const type of ["INCOME", "EXPENSE"]) await assert.rejects(move({ amount, type }), z.ZodError);
    }
    assert.equal(await db.cashMovement.count({ where: { cashShiftId: shift } }), 0);
  });

  await t.test("una clave identifica contenido y responsable incluso ante reintentos simultáneos", async () => {
    const [first, retry] = await Promise.all([move(), move({ amount: "2.5" })]);
    assert.equal(first, retry);
    for (const change of [
      { type: "EXPENSE" },
      { amount: "2.51" },
      { reason: "Otro concepto de prueba" },
      { cashShiftId: "otro" },
    ]) {
      await assert.rejects(move(change), { code: "CASH_CONFLICT" });
    }
    await assert.rejects(addCashMovement(second, input), { code: "CASH_CONFLICT" });
    await assert.rejects(addCashMovement(foreign, input), { code: "CASH_CONFLICT" });
    assert.equal(await db.cashMovement.count({ where: { cashShiftId: shift } }), 1);
    assert.equal(await db.auditLog.count({ where: { entityId: first, action: "CASH_INCOME" } }), 1);
  });

  await t.test("reutilizar simultáneamente una clave con contenido distinto no modifica el original", async () => {
    const requestKey = randomUUID();
    const attempts = await queued([
      () => move({ amount: "0.01", requestKey }),
      () => move({ amount: "0.02", requestKey }),
    ]);
    assert.equal(attempts[0].status, "fulfilled");
    assert.equal(attempts[1].status, "rejected");
    if (attempts[1].status === "rejected") assert.equal(attempts[1].reason.code, "CASH_CONFLICT");
    const persisted = await db.cashMovement.findUniqueOrThrow({ where: { requestKey } });
    assert.equal(persisted.amount.toFixed(2), "0.01");
    assert.equal(await db.auditLog.count({ where: { entityId: persisted.id } }), 1);
  });

  await t.test("dos retiros en competencia agotan el saldo una sola vez y permiten cerrar en cero", async () => {
    const expense = { type: "EXPENSE", amount: "12.51", requestKey: randomUUID() };
    await assert.rejects(move({ ...expense, amount: "12.52" }), { code: "CASH_INSUFFICIENT" });
    const attempts = await queued([() => move(expense), () => move({ ...expense, requestKey: randomUUID() })]);
    assert.equal(attempts.filter((result) => result.status === "fulfilled").length, 1);
    assert.deepEqual(
      attempts.flatMap((result) => (result.status === "rejected" ? [result.reason.code] : [])),
      ["CASH_INSUFFICIENT"],
    );
    assert.equal(await db.cashMovement.count({ where: { cashShiftId: shift, type: "EXPENSE" } }), 1);
    await assert.rejects(move({ ...expense, amount: "0.01", requestKey: randomUUID() }), { code: "CASH_INSUFFICIENT" });
    await closeCash(staff, { id: shift, counted: "0" });
    const closed = await db.cashShift.findUniqueOrThrow({ where: { id: shift } });
    assert.equal(closed.expected?.toFixed(2), "0.00");
    assert.equal(closed.difference?.toFixed(2), "0.00");
    assert.equal(
      await move(),
      (await db.cashMovement.findUniqueOrThrow({ where: { requestKey: input.requestKey } })).id,
    );
    await assert.rejects(move({ requestKey: randomUUID() }), { code: "CASH_CONFLICT" });
    await assert.rejects(move({ amount: "2.51" }), { code: "CASH_CONFLICT" });
    assert.equal(await closeCash(staff, { id: shift, counted: "0.00" }), shift);
    await assert.rejects(closeCash(staff, { id: shift, counted: "1" }), { code: "CASH_CONFLICT" });
    assert.equal(await db.auditLog.count({ where: { entityId: shift, action: "CASH_CLOSED" } }), 1);
  });

  for (const movementFirst of [true, false]) {
    await t.test(
      movementFirst
        ? "retiro encolado antes del cierre queda incluido por debajo del fondo"
        : "cierre encolado antes del retiro rechaza el movimiento tardío",
      async () => {
        const id = await openCash(staff, { opening: "9", requestKey: randomUUID() });
        const movement = () => move({ cashShiftId: id, type: "EXPENSE", amount: "1", requestKey: randomUUID() });
        const closing = () => closeCash(staff, { id, counted: movementFirst ? "8" : "9" });
        const results = await queued(movementFirst ? [movement, closing] : [closing, movement]);
        assert.equal(results[0].status, "fulfilled");
        assert.equal(results[1].status, movementFirst ? "fulfilled" : "rejected");
        if (results[1].status === "rejected") assert.equal(results[1].reason.code, "CASH_CONFLICT");
        assert.equal(await db.cashMovement.count({ where: { cashShiftId: id } }), movementFirst ? 1 : 0);
        const closed = await db.cashShift.findUniqueOrThrow({ where: { id } });
        assert.equal(closed.expected?.toFixed(2), movementFirst ? "8.00" : "9.00");
        assert.equal(closed.difference?.toFixed(2), "0.00");
        assert.equal(await db.auditLog.count({ where: { entityId: id, action: "CASH_CLOSED" } }), 1);
      },
    );
  }

  await t.test("saldo exacto incluye ambos cobros en efectivo y excluye transferencias y otros turnos", async () => {
    const id = await openCash(staff, { opening: "0.10", requestKey: randomUUID() });
    const otherShift = await openCash(second, { opening: "0", requestKey: randomUUID() });
    const customer = await db.customer.create({
      data: { gymId: gym.id, code: "CAJA", firstName: "Caja", lastName: "Prueba", phone: "55550000" },
    });
    const plan = await db.membershipPlan.create({
      data: { gymId: gym.id, name: "Caja prueba", price: "0.20", durationDays: 1 },
    });
    async function payment(
      amount: string,
      method: "CASH" | "TRANSFER",
      status: "CONFIRMED" | "PENDING",
      cashShiftId: string | null = id,
    ) {
      const membership = await db.membership.create({
        data: {
          gymId: gym.id,
          customerId: customer.id,
          planId: plan.id,
          planName: plan.name,
          appliedPrice: amount,
          startDate: new Date("2026-11-25"),
          endDate: new Date("2026-11-25"),
          requestKey: randomUUID(),
        },
      });
      await db.payment.create({
        data: {
          gymId: gym.id,
          membershipId: membership.id,
          cashShiftId,
          amount,
          method,
          status,
          reference: "PRUEBA",
          recordedById: staff.user.id,
          requestKey: randomUUID(),
          ...(status === "CONFIRMED" ? { decidedById: staff.user.id, decidedAt: new Date() } : {}),
        },
      });
    }
    async function sale(amount: string, cashShiftId: string) {
      const sale = await db.sale.create({
        data: { gymId: gym.id, actorId: staff.user.id, total: amount, requestKey: randomUUID() },
      });
      await db.salePayment.create({ data: { gymId: gym.id, saleId: sale.id, cashShiftId, amount } });
    }
    await payment("0.20", "CASH", "CONFIRMED");
    await sale("0.30", id);
    await payment("99", "TRANSFER", "PENDING");
    await payment("88", "TRANSFER", "CONFIRMED");
    await payment("77", "CASH", "CONFIRMED", null);
    await sale("55", otherShift);
    await move({ cashShiftId: id, amount: "0.01", requestKey: randomUUID() });
    await assert.rejects(move({ cashShiftId: id, type: "EXPENSE", amount: "0.62", requestKey: randomUUID() }), {
      code: "CASH_INSUFFICIENT",
    });
    await move({ cashShiftId: id, type: "EXPENSE", amount: "0.60", requestKey: randomUUID() });
    await assert.rejects(closeCash(staff, { id, counted: "0" }), { code: "CASH_REASON" });
    await closeCash(staff, { id, counted: "0.01" });
    const closed = await db.cashShift.findUniqueOrThrow({ where: { id } });
    assert.equal(closed.expected?.toFixed(2), "0.01");
    assert.equal(closed.difference?.toFixed(2), "0.00");
  });

  await t.test("las restricciones SQL conservan estados válidos y rechazan montos no positivos", async () => {
    const sql = new Client({ connectionString: process.env.TEST_DATABASE_URL });
    await sql.connect();
    try {
      for (const amount of ["0", "-0.01"]) {
        await assert.rejects(
          sql.query(
            `INSERT INTO "CashMovement" (id,"gymId","cashShiftId","actorId","requestKey",type,amount,reason) VALUES ($1,$2,$3,$4,$5,'EXPENSE',$6,'Prueba SQL aislada')`,
            [randomUUID(), gym.id, shift, admin.user.id, randomUUID(), amount],
          ),
          { code: "23514", constraint: "cash_movement_positive" },
        );
      }
      for (const invalid of [
        "expected = -1, counted = 0, difference = 1",
        "counted = -1, difference = -1",
        "difference = 1",
        "expected = NULL",
        '"closedAt" = NULL',
        '"closedAt" = "openedAt" - interval \'1 second\'',
      ]) {
        await assert.rejects(sql.query(`UPDATE "CashShift" SET ${invalid} WHERE id = $1`, [shift]), {
          code: "23514",
          constraint: "cash_state",
        });
      }
    } finally {
      await sql.end();
    }
  });
});
