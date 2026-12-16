import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

test("expenses: permissions, persistence, idempotency and financial reports", async (t) => {
  const url = new URL(process.env.TEST_DATABASE_URL!);
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.pathname, "/mastergym_test");
  assert.equal(process.env.DATABASE_URL, process.env.TEST_DATABASE_URL);
  const { getDb } = await import("../src/lib/db");
  const { createExpense, voidExpense, getExpenses } = await import("../src/services/expenses");
  const { getFinancialSummary } = await import("../src/services/financial-summary");
  const { financialCsv } = await import("../src/services/report-export");
  const { cashTotals, expectedCash, openCash, addCashMovement } = await import("../src/services/cash");
  const db = getDb();
  t.after(() => db.$disconnect());
  const gym = await db.gym.create({ data: { slug: randomUUID(), name: "Isolated expense tests" } });
  const otherGym = await db.gym.create({ data: { slug: randomUUID(), name: "Foreign expense tests" } });
  const user = await db.user.create({
    data: { gymId: gym.id, email: "admin@example.test", name: "Admin", role: "ADMIN", passwordHash: "disabled" },
  });
  const otherUser = await db.user.create({
    data: { gymId: otherGym.id, email: "admin@example.test", name: "Other", role: "ADMIN", passwordHash: "disabled" },
  });
  const ctx = { gym, user, sessionId: "test" },
    other = { gym: otherGym, user: otherUser, sessionId: "test" };
  const staff = { ...ctx, user: { ...user, role: "STAFF" as const } };
  const day = "2020-01-01";
  const input = () => ({
    category: "Servicios",
    description: "Pago de electricidad",
    amount: "0.10",
    method: "CASH",
    paidAt: day,
    requestKey: randomUUID(),
  });
  let id = "";

  await t.test("ADMIN only, Zod rejects invalid money/dates and isolation on reads/writes", async () => {
    await assert.rejects(createExpense(staff, input()), { code: "FORBIDDEN" });
    await assert.rejects(getExpenses(staff, day, day), { code: "FORBIDDEN" });
    await assert.rejects(getFinancialSummary(staff, day, day), { code: "FORBIDDEN" });
    for (const patch of [
      { amount: "0" },
      { amount: "-1" },
      { amount: "0.001" },
      { amount: "1e2" },
      { paidAt: "2020-02-30" },
      { paidAt: "2999-01-01" },
      { category: " " },
    ]) {
      await assert.rejects(createExpense(ctx, { ...input(), ...patch }));
    }
    id = await createExpense(ctx, input());
    assert.equal((await getExpenses(other, day, day)).count, 0);
    await assert.rejects(voidExpense(other, { id, reason: "Intento de otro gimnasio", requestKey: randomUUID() }), {
      code: "EXPENSE_CONFLICT",
    });
    await assert.rejects(voidExpense(staff, { id, reason: "Intento de recepcionista", requestKey: randomUUID() }), {
      code: "FORBIDDEN",
    });
    const row = await db.expense.findUniqueOrThrow({ where: { id } });
    assert.equal(row.gymId, gym.id);
    assert.equal(row.paidAt.toISOString(), "2020-01-01T06:00:00.000Z");
  });
  await t.test("concurrent retries create one row/audit; payload mismatch conflicts", async () => {
    const d = input();
    const ids = await Promise.all([createExpense(ctx, d), createExpense(ctx, d)]);
    assert.equal(ids[0], ids[1]);
    assert.equal(await db.auditLog.count({ where: { gymId: gym.id, entityId: ids[0], action: "EXPENSE_CREATED" } }), 1);
    await assert.rejects(createExpense(ctx, { ...d, amount: "0.20" }), { code: "EXPENSE_CONFLICT" });
    assert.notEqual(await createExpense(other, d), ids[0]);
  });
  await t.test("filters and category totals cover all pages, with exact Decimal sums", async () => {
    await createExpense(ctx, { ...input(), category: "=Alquiler", amount: "0.20", method: "TRANSFER" });
    const data = await getExpenses(ctx, day, day);
    assert.equal(data.total, "0.40");
    assert.equal(data.count, 3);
    assert.equal((await getExpenses(ctx, day, day, { method: "TRANSFER" })).total, "0.20");
    assert.equal((await getExpenses(ctx, day, day, { category: "Servicios", page: 2 })).total, "0.20");
    assert.equal((await getExpenses(ctx, day, day, { page: 2 })).rows.length, 0);
    assert.equal((await getExpenses(ctx, "2020-01-02", "2020-01-02")).total, "0.00");
  });
  await t.test("income includes confirmed memberships/sales, excludes pending and counts refunds once", async () => {
    const customer = await db.customer.create({
      data: { gymId: gym.id, code: "EXP", firstName: "Test", lastName: "Expense", phone: "55555555" },
    });
    const plan = await db.membershipPlan.create({
      data: { gymId: gym.id, name: "Expense fixture", price: "10", durationDays: 1 },
    });
    const membership = await db.membership.create({
      data: {
        gymId: gym.id,
        customerId: customer.id,
        planId: plan.id,
        planName: plan.name,
        appliedPrice: "10",
        startDate: new Date(day),
        endDate: new Date(day),
        requestKey: randomUUID(),
      },
    });
    const at = new Date("2020-01-01T06:00:00Z");
    const payment = await db.payment.create({
      data: {
        gymId: gym.id,
        membershipId: membership.id,
        amount: "10.10",
        method: "TRANSFER",
        reference: "TEST-REFERENCE",
        status: "CONFIRMED",
        recordedById: user.id,
        decidedById: user.id,
        decidedAt: at,
        requestKey: randomUUID(),
      },
    });
    const pendingMembership = await db.membership.create({
      data: {
        gymId: gym.id,
        customerId: customer.id,
        planId: plan.id,
        planName: plan.name,
        appliedPrice: "999",
        startDate: new Date(day),
        endDate: new Date(day),
        requestKey: randomUUID(),
      },
    });
    await db.payment.create({
      data: {
        gymId: gym.id,
        membershipId: pendingMembership.id,
        amount: "999",
        method: "TRANSFER",
        reference: "TEST-REFERENCE",
        status: "PENDING",
        recordedById: user.id,
        requestKey: randomUUID(),
      },
    });
    const sale = await db.sale.create({
      data: { gymId: gym.id, actorId: user.id, total: "20.20", requestKey: randomUUID() },
    });
    await db.salePayment.create({
      data: {
        gymId: gym.id,
        saleId: sale.id,
        amount: "20.20",
        method: "CASH",
        status: "CONFIRMED",
        createdAt: new Date("2020-01-02T05:59:59Z"),
      },
    });
    await db.compensation.create({
      data: {
        gymId: gym.id,
        actorId: user.id,
        paymentId: payment.id,
        kind: "REFUND",
        amount: "0.30",
        method: "TRANSFER",
        reference: "TEST-REFUND",
        reason: "Isolated test refund",
        requestKey: randomUUID(),
        revision: 1,
        fingerprint: "0".repeat(64),
        createdAt: at,
      },
    });
    const summary = await getFinancialSummary(ctx, day, day);
    assert.equal(summary.memberships, "10.10");
    assert.equal(summary.sales, "20.20");
    assert.equal(summary.income, "30.00");
    assert.equal(summary.expenses, "0.40");
    assert.equal(summary.profit, "29.60");
    assert.equal((await getFinancialSummary(ctx, "2020-01-02", "2020-01-02")).income, "0.00");
    assert.equal((await getFinancialSummary(other, day, day)).income, "0.00");
  });
  await t.test("cash withdrawals affect cash once and never duplicate financial expenses", async () => {
    const shiftId = await openCash(ctx, { opening: "10", requestKey: randomUUID() });
    const movementId = await addCashMovement(ctx, {
      cashShiftId: shiftId,
      type: "EXPENSE",
      amount: "0.40",
      reason: "Retiro para gastos de prueba",
      requestKey: randomUUID(),
    });
    await db.cashMovement.update({ where: { id: movementId }, data: { createdAt: new Date("2020-01-01T12:00:00Z") } });
    assert.equal((await getFinancialSummary(ctx, day, day)).profit, "29.60");
    const balance = await db.$transaction(async (tx) =>
      expectedCash(
        new (await import("../src/generated/prisma/client")).Prisma.Decimal(10),
        await cashTotals(tx, gym.id, shiftId),
      ),
    );
    assert.equal(balance.toFixed(2), "9.60");
    assert.equal(await db.cashMovement.count({ where: { gymId: gym.id } }), 1);
  });
  await t.test(
    "void preserves original, is concurrent-idempotent and removes expense from original period",
    async () => {
      const d = { id, requestKey: randomUUID(), reason: "Registro duplicado por error" };
      assert.deepEqual(await Promise.all([voidExpense(ctx, d), voidExpense(ctx, d)]), [id, id]);
      await assert.rejects(voidExpense(ctx, { ...d, reason: "Otro motivo diferente" }), { code: "EXPENSE_CONFLICT" });
      await assert.rejects(voidExpense(ctx, { ...d, requestKey: randomUUID() }), { code: "EXPENSE_CONFLICT" });
      const row = await db.expense.findUniqueOrThrow({ where: { id } });
      assert.equal(row.amount.toFixed(2), "0.10");
      assert.ok(row.voidedAt);
      assert.equal(await db.auditLog.count({ where: { gymId: gym.id, entityId: id, action: "EXPENSE_VOIDED" } }), 1);
      assert.equal((await getExpenses(ctx, day, day, { status: "all" })).count, 3);
      assert.equal((await getExpenses(ctx, day, day, { status: "voided" })).total, "0.00");
      assert.equal((await getFinancialSummary(ctx, day, day)).profit, "29.70");
      assert.equal(await db.cashMovement.count({ where: { gymId: gym.id } }), 1);
    },
  );
  await t.test("CSV matches summary and rejects STAFF; invalid date ranges rejected", async () => {
    let csv = "";
    for await (const chunk of financialCsv(ctx, day, day)) csv += chunk;
    assert.ok(csv.includes('"Utilidad por cobros","29.70"'));
    assert.ok(csv.includes('"Gasto: =Alquiler","0.20"'));
    await assert.rejects(financialCsv(staff, day, day).next(), { code: "FORBIDDEN" });
    await assert.rejects(getFinancialSummary(ctx, "2020-02-30", day));
    await assert.rejects(getFinancialSummary(ctx, "2021-01-01", day));
  });
});
