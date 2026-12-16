import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

test("correcciones de cierre: original, permisos, auditoría y reportes", async (t) => {
  const url = new URL(process.env.TEST_DATABASE_URL!);
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.pathname, "/mastergym_test");
  assert.equal(process.env.DATABASE_URL, process.env.TEST_DATABASE_URL);
  const { getDb } = await import("../src/lib/db");
  const db = getDb();
  t.after(() => db.$disconnect());
  const { openCash, closeCash, addCashMovement } = await import("../src/services/cash");
  const { correctCashClosing, getCashClosingReport } = await import("../src/services/cash-corrections");
  const { getCommercialReport } = await import("../src/services/reports");
  const { createSale } = await import("../src/services/inventory");
  const { todayGuatemala } = await import("../src/lib/membership-rules");
  const gym = await db.gym.create({ data: { slug: randomUUID(), name: "Isolated closing corrections" } });
  const user = await db.user.create({
    data: {
      gymId: gym.id,
      name: "Admin",
      email: "admin@example.test",
      role: "ADMIN",
      passwordHash: "disabled-test-account",
    },
  });
  const staffUser = await db.user.create({
    data: {
      gymId: gym.id,
      name: "Reception",
      email: "staff@example.test",
      role: "STAFF",
      passwordHash: "disabled-test-account",
    },
  });
  const ctx = { gym, user, sessionId: "test" },
    staff = { gym, user: staffUser, sessionId: "test" };
  const foreignGym = await db.gym.create({ data: { slug: randomUUID(), name: "Other gym" } });
  const foreignUser = await db.user.create({
    data: {
      gymId: foreignGym.id,
      name: "Other admin",
      email: "admin@example.test",
      role: "ADMIN",
      passwordHash: "disabled-test-account",
    },
  });
  const foreign = { gym: foreignGym, user: foreignUser, sessionId: "test" };
  const id = await openCash(staff, { opening: "100", requestKey: randomUUID() });
  const d = {
    cashShiftId: id,
    counted: "100.00",
    revision: 0,
    reason: "Reconteo verificado por administrador",
    requestKey: randomUUID(),
  };

  await t.test("only same-tenant ADMIN may correct a closed shift; rejects invalid inputs", async () => {
    await assert.rejects(correctCashClosing(ctx, d));
    await closeCash(staff, { id, counted: "99", note: "Faltante inicial verificado" });
    await assert.rejects(correctCashClosing(staff, d), { code: "FORBIDDEN" });
    await assert.rejects(correctCashClosing(foreign, d));
    await assert.rejects(getCashClosingReport(staff), { code: "FORBIDDEN" });
    for (const changes of [
      { reason: "corto" },
      { counted: "-1" },
      { counted: "0.001" },
      { counted: "NaN" },
      { counted: "1e2" },
      { counted: "10000000000.00" },
      { counted: "99" },
      { revision: -1 },
    ])
      await assert.rejects(correctCashClosing(ctx, { ...d, ...changes }));
    assert.equal(await db.cashClosingCorrection.count({ where: { cashShiftId: id } }), 0);
  });
  await t.test("identical concurrent correction preserves original and emits one complete audit", async () => {
    const original = await db.cashShift.findUniqueOrThrow({ where: { id } });
    const results = await Promise.all([
      correctCashClosing(ctx, d),
      correctCashClosing(ctx, { ...d, counted: "100.0" }),
    ]);
    assert.equal(results[0], results[1]);
    assert.deepEqual(await db.cashShift.findUniqueOrThrow({ where: { id } }), original);
    const c = await db.cashClosingCorrection.findUniqueOrThrow({ where: { id: results[0] } });
    assert.equal(c.previousCounted.toFixed(2), "99.00");
    assert.equal(c.previousDifference.toFixed(2), "-1.00");
    assert.equal(c.expected.toFixed(2), "100.00");
    assert.equal(c.counted.toFixed(2), "100.00");
    assert.equal(c.difference.toFixed(2), "0.00");
    const audit = await db.auditLog.findMany({ where: { entityId: c.id, action: "CASH_CLOSING_CORRECTED" } });
    assert.equal(audit.length, 1);
    assert.equal(audit[0].actorId, user.id);
    assert.deepEqual(audit[0].metadata, {
      cashShiftId: id,
      revision: 1,
      originalClosedAt: original.closedAt!.toISOString(),
      expected: "100.00",
      previousCounted: "99.00",
      counted: "100.00",
      previousDifference: "-1.00",
      difference: "0.00",
      reason: d.reason,
    });
    assert.equal(await closeCash(staff, { id, counted: "99", note: "Faltante inicial verificado" }), id);
    assert.deepEqual(await db.cashShift.findUniqueOrThrow({ where: { id } }), original);
    await assert.rejects(correctCashClosing(ctx, { ...d, counted: "101" }));
    await assert.rejects(correctCashClosing(ctx, { ...d, reason: "Otro motivo distinto" }));
    await assert.rejects(correctCashClosing(foreign, d));
  });
  await t.test("stale/new keys cannot overwrite another correction; chain retains previous values", async () => {
    await assert.rejects(correctCashClosing(ctx, { ...d, requestKey: randomUUID() }));
    const results = await Promise.allSettled([
      correctCashClosing(ctx, { ...d, requestKey: randomUUID(), revision: 1, counted: "101" }),
      correctCashClosing(ctx, { ...d, requestKey: randomUUID(), revision: 1, counted: "102" }),
    ]);
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    const c = await db.cashClosingCorrection.findFirstOrThrow({ where: { cashShiftId: id, revision: 2 } });
    assert.equal(c.previousCounted.toFixed(2), "100.00");
    await correctCashClosing(ctx, { ...d, requestKey: randomUUID(), revision: 2, counted: "99.00" });
    const third = await db.cashClosingCorrection.findFirstOrThrow({ where: { cashShiftId: id, revision: 3 } });
    assert.equal(third.previousCounted.toFixed(2), c.counted.toFixed(2));
    assert.equal(third.difference.toFixed(2), "-1.00");
    assert.equal(await db.auditLog.count({ where: { gymId: gym.id, action: "CASH_CLOSING_CORRECTED" } }), 3);
  });
  await t.test("correction does not reopen shift, accept late movements or alter a new shift", async () => {
    const next = await openCash(staff, { opening: "5", requestKey: randomUUID() });
    const originalNext = await db.cashShift.findUniqueOrThrow({ where: { id: next } });
    await assert.rejects(
      addCashMovement(ctx, {
        cashShiftId: id,
        type: "INCOME",
        amount: "1",
        reason: "Movimiento tardio rechazado",
        requestKey: randomUUID(),
      }),
    );
    await assert.rejects(correctCashClosing(ctx, { ...d, cashShiftId: next, requestKey: randomUUID() }));
    await correctCashClosing(ctx, { ...d, requestKey: randomUUID(), revision: 3, counted: "0" });
    assert.deepEqual(await db.cashShift.findUniqueOrThrow({ where: { id: next } }), originalNext);
    assert.ok((await db.cashShift.findUniqueOrThrow({ where: { id } })).closedAt);
    assert.equal(await db.cashMovement.count({ where: { cashShiftId: id } }), 0);
    await closeCash(staff, { id: next, counted: "5" });
  });
  await t.test("reports expose original/current values without changing commercial income or dates", async () => {
    const shift = await openCash(ctx, { opening: "100", requestKey: randomUUID() });
    const product = await db.product.create({
      data: { gymId: gym.id, sku: "REPORT", name: "Report test", category: "Test", price: "5", cost: "1", stock: 1 },
    });
    await createSale(ctx, {
      received: true,
      requestKey: randomUUID(),
      items: [{ productId: product.id, version: 1, quantity: 1 }],
    });
    await closeCash(ctx, { id: shift, counted: "104", note: "Revisar faltante inicial" });
    // Historical fixture only; the service must preserve these original timestamps.
    await db.cashShift.update({
      where: { id: shift },
      data: { openedAt: new Date("2020-01-01T12:00:00Z"), closedAt: new Date("2020-01-02T05:59:59Z") },
    });
    const original = await db.cashShift.findUniqueOrThrow({ where: { id: shift } });
    const commercial = await getCommercialReport(ctx);
    await correctCashClosing(ctx, { ...d, cashShiftId: shift, requestKey: randomUUID(), counted: "105" });
    assert.deepEqual(await getCommercialReport(ctx), commercial);
    assert.deepEqual(await db.cashShift.findUniqueOrThrow({ where: { id: shift } }), original);
    const report = await getCashClosingReport(ctx, "2020-01-01", "2020-01-01");
    assert.equal(report.length, 1);
    assert.equal(report[0].id, shift);
    assert.equal(report[0].originalCounted, "104.00");
    assert.equal(report[0].counted, "105.00");
    assert.equal(report[0].originalDifference, "-1.00");
    assert.equal(report[0].difference, "0.00");
    assert.equal(report[0].correctedBy, "Admin");
    assert.equal(report[0].reason, d.reason);
    assert.equal(report[0].revision, 1);
    assert.ok(report[0].correctedAt! > report[0].closedAt);
    assert.equal(
      (await getCashClosingReport(ctx, todayGuatemala(), todayGuatemala())).some((r) => r.id === shift),
      false,
    );
    assert.equal((await getCashClosingReport(foreign, "2020-01-01", "2020-01-01")).length, 0);
    await assert.rejects(getCashClosingReport(ctx, "invalid", todayGuatemala()));
    await assert.rejects(getCashClosingReport(ctx, "2020-01-01", todayGuatemala()));
  });
  await t.test(
    "corrections are immutable and SQL rejects inconsistent differences and cross-tenant links",
    async () => {
      const c = await db.cashClosingCorrection.findFirstOrThrow({ where: { cashShiftId: id } });
      await assert.rejects(
        db.cashClosingCorrection.update({ where: { id: c.id }, data: { reason: "Intento de editar historial" } }),
      );
      await assert.rejects(db.cashClosingCorrection.delete({ where: { id: c.id } }));
      const data = {
        gymId: gym.id,
        cashShiftId: id,
        actorId: user.id,
        requestKey: randomUUID(),
        revision: 100,
        expected: "100",
        previousCounted: "0",
        previousDifference: "-100",
        counted: "1",
        difference: "-99",
        reason: "Prueba de restricciones",
      };
      await assert.rejects(db.cashClosingCorrection.create({ data: { ...data, difference: "0" } }));
      await assert.rejects(db.cashClosingCorrection.create({ data: { ...data, actorId: foreignUser.id } }));
      await assert.rejects(db.cashClosingCorrection.create({ data: { ...data, counted: "-1", difference: "-101" } }));
    },
  );
});
