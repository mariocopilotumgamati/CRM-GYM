import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

test("compensaciones: límites, duplicados y efectos transaccionales", async (t) => {
  const url = new URL(process.env.TEST_DATABASE_URL!);
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.pathname, "/mastergym_test");
  assert.equal(process.env.DATABASE_URL, process.env.TEST_DATABASE_URL);
  const { getDb } = await import("../src/lib/db");
  const db = getDb();
  t.after(() => db.$disconnect());
  const { compensatePayment } = await import("../src/services/compensations");
  const { recordPayment, decidePayment } = await import("../src/services/payments");
  const { createSale, decideSalePayment } = await import("../src/services/inventory");
  const { openCash, closeCash, cashTotals, expectedCash } = await import("../src/services/cash");
  const { getCommercialReport } = await import("../src/services/reports");
  const { registerAccess } = await import("../src/services/access");
  const { todayGuatemala } = await import("../src/lib/membership-rules");
  const evidence = { bytes: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), mimeType: "image/png" };
  async function fixture() {
    const gym = await db.gym.create({ data: { slug: randomUUID(), name: "Isolated refunds" } });
    const user = await db.user.create({
      data: {
        gymId: gym.id,
        name: "Refund admin",
        email: "admin@example.test",
        role: "ADMIN",
        passwordHash: "disabled-test-account",
      },
    });
    const ctx = { gym, user, sessionId: "test" };
    const customer = await db.customer.create({
      data: { gymId: gym.id, code: "REFUND", firstName: "Test", lastName: "Refund", phone: "55555555" },
    });
    const plan = await db.membershipPlan.create({
      data: { gymId: gym.id, name: "Test", price: "10.00", durationDays: 30 },
    });
    const membership = await db.membership.create({
      data: {
        gymId: gym.id,
        customerId: customer.id,
        planId: plan.id,
        planName: plan.name,
        startDate: new Date(todayGuatemala()),
        endDate: new Date(new Date(todayGuatemala()).getTime() + 30 * 86400000),
        appliedPrice: "10.00",
        requestKey: randomUUID(),
      },
    });
    const product = await db.product.create({
      data: {
        gymId: gym.id,
        sku: "TEST",
        name: "Test product",
        category: "Test",
        cost: "0.10",
        price: "2.50",
        stock: 20,
      },
    });
    return { ctx, membership, customer, product };
  }
  type Fixture = Awaited<ReturnType<typeof fixture>>;
  const payment = async (f: Fixture, method: "CASH" | "TRANSFER" = "CASH") =>
    recordPayment(
      f.ctx,
      {
        membershipId: f.membership.id,
        method,
        reference: method === "TRANSFER" ? "original-bank" : "",
        requestKey: randomUUID(),
      },
      method === "TRANSFER" ? evidence : undefined,
    );
  const sale = async (f: Fixture, method: "CASH" | "TRANSFER" = "CASH") => {
    const saleId = await createSale(
      f.ctx,
      {
        method,
        reference: method === "TRANSFER" ? "sale-bank" : "",
        received: method === "CASH",
        requestKey: randomUUID(),
        items: [
          {
            productId: f.product.id,
            quantity: 4,
            version: (await db.product.findUniqueOrThrow({ where: { id: f.product.id } })).version,
          },
        ],
      },
      method === "TRANSFER" ? evidence : undefined,
    );
    return db.salePayment.findUniqueOrThrow({ where: { saleId }, include: { sale: { include: { items: true } } } });
  };
  const request = (sourceId: string, amount = "10.00", source = "MEMBERSHIP") => ({
    source,
    sourceId,
    amount,
    revision: 0,
    requestKey: randomUUID(),
    kind: "REFUND",
    acknowledged: true,
    reason: "Reintegro autorizado de prueba",
    restock: false,
  });
  const balance = async (f: Fixture, shiftId: string) => {
    const shift = await db.cashShift.findUniqueOrThrow({ where: { id: shiftId } });
    return expectedCash(shift.opening, await db.$transaction((tx) => cashTotals(tx, f.ctx.gym.id, shiftId))).toFixed(2);
  };
  await t.test(
    "membership partial/full refund preserves receipt, ends access only at total and blocks duplicates",
    async () => {
      const f = await fixture(),
        shift = await openCash(f.ctx, { opening: "0", requestKey: randomUUID() });
      const id = await payment(f),
        original = await db.payment.findUniqueOrThrow({ where: { id } });
      const partial = request(id, "3.25");
      const ids = await Promise.all([compensatePayment(f.ctx, partial), compensatePayment(f.ctx, partial)]);
      assert.equal(ids[0], ids[1]);
      assert.equal(await balance(f, shift), "6.75");
      assert.equal((await db.membership.findUniqueOrThrow({ where: { id: f.membership.id } })).status, "ACTIVE");
      await assert.rejects(compensatePayment(f.ctx, { ...partial, requestKey: randomUUID() }));
      await assert.rejects(compensatePayment(f.ctx, { ...partial, amount: "2.00" }));
      await assert.rejects(compensatePayment(f.ctx, { ...request(id, "6.76"), revision: 1 }));
      await compensatePayment(f.ctx, { ...request(id, "6.75"), revision: 1 });
      assert.equal(await balance(f, shift), "0.00");
      assert.equal((await db.membership.findUniqueOrThrow({ where: { id: f.membership.id } })).status, "CANCELLED");
      const access = await registerAccess(f.ctx, {
        source: "MANUAL",
        value: f.customer.code,
        requestKey: randomUUID(),
      });
      assert.equal(access.allowed, false);
      assert.deepEqual(await db.payment.findUniqueOrThrow({ where: { id } }), original);
      await assert.rejects(compensatePayment(f.ctx, { ...request(id, "0.01"), revision: 2 }));
      assert.equal(await db.compensation.count({ where: { paymentId: id } }), 2);
      assert.equal(await db.auditLog.count({ where: { gymId: f.ctx.gym.id, action: "PAYMENT_REFUNDED" } }), 2);
      const report = await getCommercialReport(f.ctx);
      assert.equal(report.gross, "10.00");
      assert.equal(report.refunds, "10.00");
      assert.equal(report.total, "0.00");
    },
  );
  await t.test("invalid amounts, pending/rejected payments, STAFF and foreign gyms are rejected", async () => {
    const f = await fixture(),
      id = await payment(f, "TRANSFER");
    await assert.rejects(compensatePayment(f.ctx, request(id)));
    await decidePayment(f.ctx, { id, decision: "REJECTED", reason: "Banco no acredita transferencia" });
    await assert.rejects(compensatePayment(f.ctx, request(id)));
    const other = await fixture();
    await openCash(other.ctx, { opening: "0", requestKey: randomUUID() });
    const paid = await payment(other);
    await assert.rejects(compensatePayment(f.ctx, request(paid)));
    await assert.rejects(
      compensatePayment({ ...other.ctx, user: { ...other.ctx.user, role: "STAFF" } }, request(paid)),
      { code: "FORBIDDEN" },
    );
    for (const amount of ["-1", "0", "0.001", "NaN", "1e2", "10.01", "100000000000"])
      await assert.rejects(compensatePayment(other.ctx, request(paid, amount)));
    await assert.rejects(compensatePayment(other.ctx, { ...request(paid), reason: "short" }));
    await assert.rejects(compensatePayment(other.ctx, { ...request(paid), acknowledged: false }));
    assert.equal(await db.compensation.count({ where: { gymId: other.ctx.gym.id } }), 0);
  });
  await t.test(
    "two distinct stale requests cannot duplicate a partial refund even with sufficient balance",
    async () => {
      const f = await fixture();
      await openCash(f.ctx, { opening: "0", requestKey: randomUUID() });
      const id = await payment(f);
      const results = await Promise.allSettled([
        compensatePayment(f.ctx, request(id, "2")),
        compensatePayment(f.ctx, request(id, "2")),
      ]);
      assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
      assert.equal(
        (await db.compensation.aggregate({ where: { paymentId: id }, _sum: { amount: true } }))._sum.amount?.toFixed(2),
        "2.00",
      );
      await assert.rejects(compensatePayment(f.ctx, { ...request(id, "10"), kind: "VOID", revision: 1 }));
    },
  );
  await t.test(
    "sale void restores all stock once, preserves original and blocks over-returned quantities",
    async () => {
      const f = await fixture();
      await openCash(f.ctx, { opening: "0", requestKey: randomUUID() });
      const p = await sale(f);
      const original = await db.salePayment.findUniqueOrThrow({ where: { id: p.id } });
      const d = { ...request(p.id, "10", "SALE"), kind: "VOID", restock: true };
      await assert.rejects(compensatePayment(f.ctx, { ...d, amount: "9" }));
      await assert.rejects(compensatePayment(f.ctx, { ...d, restock: false }));
      const ids = await Promise.all([compensatePayment(f.ctx, d), compensatePayment(f.ctx, d)]);
      assert.equal(ids[0], ids[1]);
      assert.equal((await db.product.findUniqueOrThrow({ where: { id: f.product.id } })).stock, 20);
      assert.equal(await db.inventoryMovement.count({ where: { compensationId: ids[0] } }), 1);
      assert.deepEqual(await db.salePayment.findUniqueOrThrow({ where: { id: p.id } }), original);
      await assert.rejects(compensatePayment(f.ctx, { ...d, requestKey: randomUUID(), revision: 1 }));
      const report = await getCommercialReport(f.ctx);
      assert.equal(report.total, "0.00");
      assert.equal(report.products[0].quantity, 0);
    },
  );
  await t.test(
    "product refunds limit units and historic prices, distinguish restock and retain other reservations",
    async () => {
      const f = await fixture();
      await openCash(f.ctx, { opening: "0", requestKey: randomUUID() });
      const p = await sale(f);
      await sale(f, "TRANSFER");
      const line = p.sale.items[0];
      const d = { ...request(p.id, "5.00", "SALE"), items: [{ saleItemId: line.id, quantity: 2 }], restock: true };
      await assert.rejects(compensatePayment(f.ctx, { ...d, items: [{ saleItemId: line.id, quantity: 5 }] }));
      await assert.rejects(compensatePayment(f.ctx, { ...d, amount: "4.99" }));
      await assert.rejects(compensatePayment(f.ctx, { ...d, items: [{ saleItemId: "foreign", quantity: 2 }] }));
      await compensatePayment(f.ctx, d);
      await assert.rejects(
        compensatePayment(f.ctx, {
          ...d,
          requestKey: randomUUID(),
          revision: 1,
          amount: "7.50",
          items: [{ saleItemId: line.id, quantity: 3 }],
        }),
      );
      await compensatePayment(f.ctx, { ...d, requestKey: randomUUID(), revision: 1, restock: false });
      const stock = await db.product.findUniqueOrThrow({ where: { id: f.product.id } });
      assert.equal(stock.stock, 18);
      assert.equal(stock.reservedStock, 4);
      assert.equal(
        await db.inventoryMovement.count({ where: { gymId: f.ctx.gym.id, compensationId: { not: null } } }),
        1,
      );
    },
  );
  await t.test("cash refund uses current ADMIN shift, cannot overdraw, closed original stays immutable", async () => {
    const f = await fixture(),
      first = await openCash(f.ctx, { opening: "0", requestKey: randomUUID() });
    const id = await payment(f);
    await closeCash(f.ctx, { id: first, counted: "10", note: "" });
    const closed = await db.cashShift.findUniqueOrThrow({ where: { id: first } });
    await assert.rejects(compensatePayment(f.ctx, request(id)), { code: "SHIFT_REQUIRED" });
    const second = await openCash(f.ctx, { opening: "5", requestKey: randomUUID() });
    await assert.rejects(compensatePayment(f.ctx, request(id)), { code: "CASH_INSUFFICIENT" });
    const entry = await compensatePayment(f.ctx, request(id, "5"));
    assert.equal((await db.compensation.findUniqueOrThrow({ where: { id: entry } })).cashShiftId, second);
    assert.equal(await balance(f, second), "0.00");
    assert.deepEqual(await db.cashShift.findUniqueOrThrow({ where: { id: first } }), closed);
    assert.equal(await db.cashMovement.count({ where: { gymId: f.ctx.gym.id } }), 0);
  });
  await t.test("refund racing closing is included once or rejected after close", async () => {
    const f = await fixture(),
      shift = await openCash(f.ctx, { opening: "0", requestKey: randomUUID() });
    const id = await payment(f);
    await Promise.allSettled([
      compensatePayment(f.ctx, request(id)),
      closeCash(f.ctx, { id: shift, counted: "0", note: "Cierre concurrente de prueba" }),
    ]);
    const closed = await db.cashShift.findUniqueOrThrow({ where: { id: shift } });
    assert.ok(closed.closedAt);
    assert.equal(closed.expected?.toFixed(2), await balance(f, shift));
    assert.ok((await db.compensation.count({ where: { paymentId: id } })) <= 1);
  });
  await t.test(
    "bank compensation requires reference, has no cash impact and reports on compensation date",
    async () => {
      const f = await fixture(),
        id = await payment(f, "TRANSFER");
      await decidePayment(f.ctx, { id, decision: "CONFIRMED" });
      await db.payment.update({ where: { id }, data: { decidedAt: new Date("2020-01-01T12:00:00Z") } });
      const d = { ...request(id), kind: "VOID" };
      await assert.rejects(compensatePayment(f.ctx, d), { code: "REFERENCE_REQUIRED" });
      const entry = await compensatePayment(f.ctx, { ...d, reference: "bank-refund-verified" });
      assert.equal((await db.compensation.findUniqueOrThrow({ where: { id: entry } })).cashShiftId, null);
      assert.equal((await getCommercialReport(f.ctx)).transfer, "-10.00");
      assert.equal((await getCommercialReport(f.ctx, "2020-01-01", "2020-01-01")).transfer, "10.00");
      await assert.rejects(db.compensation.update({ where: { id: entry }, data: { amount: "1" } }));
      await assert.rejects(db.compensation.delete({ where: { id: entry } }));
      await decidePayment(f.ctx, { id, decision: "CONFIRMED" });
      assert.equal((await db.membership.findUniqueOrThrow({ where: { id: f.membership.id } })).status, "CANCELLED");
      const p = await sale(f, "TRANSFER");
      await assert.rejects(
        compensatePayment(f.ctx, { ...request(p.id, "10", "SALE"), kind: "VOID", restock: true, reference: "refund" }),
      );
      await decideSalePayment(f.ctx, { id: p.saleId, decision: "CONFIRMED" });
      await compensatePayment(f.ctx, {
        ...request(p.id, "10", "SALE"),
        kind: "VOID",
        restock: true,
        reference: "refund-products",
      });
      assert.equal((await db.product.findUniqueOrThrow({ where: { id: f.product.id } })).stock, 20);
    },
  );
  await t.test("stock overflow rolls back money, ledger, membership and audit atomically", async () => {
    const f = await fixture();
    await openCash(f.ctx, { opening: "0", requestKey: randomUUID() });
    const p = await sale(f);
    await db.product.update({ where: { id: f.product.id }, data: { stock: 1000000 } });
    await assert.rejects(compensatePayment(f.ctx, { ...request(p.id, "10", "SALE"), kind: "VOID", restock: true }), {
      code: "STOCK_LIMIT",
    });
    assert.equal(await db.compensation.count({ where: { salePaymentId: p.id } }), 0);
    assert.equal(await db.auditLog.count({ where: { gymId: f.ctx.gym.id, entity: "Compensation" } }), 0);
  });
});
