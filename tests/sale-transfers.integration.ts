import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

test("transferencias de productos: inventario y decisiones concurrentes", async (t) => {
  const url = new URL(process.env.TEST_DATABASE_URL!);
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.pathname, "/mastergym_test");
  assert.equal(process.env.DATABASE_URL, process.env.TEST_DATABASE_URL);
  const { getDb } = await import("../src/lib/db");
  const { createSale, decideSalePayment, adjustStock } = await import("../src/services/inventory");
  const db = getDb();
  t.after(() => db.$disconnect());
  const gym = await db.gym.create({ data: { slug: randomUUID(), name: "Isolated sale tests" } });
  const user = await db.user.create({
    data: {
      gymId: gym.id,
      name: "Admin",
      email: "admin@example.test",
      role: "ADMIN",
      passwordHash: "disabled-test-account",
    },
  });
  const ctx = { gym, user, sessionId: "test" };
  const staff = { ...ctx, user: { ...user, role: "STAFF" as const } };
  const evidence = { bytes: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), mimeType: "image/png" };
  const product = await db.product.create({
    data: { gymId: gym.id, sku: "TEST", name: "Test", category: "Test", cost: "0.10", price: "0.30", stock: 10 },
  });
  const current = () => db.product.findUniqueOrThrow({ where: { id: product.id } });
  const input = async (quantity: number) => ({
    method: "TRANSFER",
    reference: "bank-123",
    requestKey: randomUUID(),
    items: [{ productId: product.id, quantity, version: (await current()).version }],
  });
  const stock = async (physical: number, reserved: number) => {
    const p = await current();
    assert.equal(p.stock, physical);
    assert.equal(p.reservedStock, reserved);
  };
  let saleId = "";
  await t.test("requires valid evidence and atomically reserves once on duplicate submission", async () => {
    const data = await input(6);
    await assert.rejects(createSale(staff, data));
    await assert.rejects(createSale(staff, data, { ...evidence, mimeType: "text/html" }));
    await assert.rejects(createSale(staff, data, { ...evidence, bytes: new Uint8Array(2097153) }));
    const ids = await Promise.all([createSale(staff, data, evidence), createSale(staff, data, evidence)]);
    assert.equal(ids[0], ids[1]);
    saleId = ids[0];
    await stock(10, 6);
    await assert.rejects(createSale(staff, { ...data, reference: "different" }, evidence));
    assert.equal(await db.inventoryMovement.count({ where: { saleId } }), 0);
    const p = await db.salePayment.findUniqueOrThrow({ where: { saleId } });
    assert.equal(p.status, "PENDING");
    assert.equal(p.amount.toFixed(2), "1.80");
    assert.equal(p.cashShiftId, null);
    const { getCommercialReport } = await import("../src/services/reports");
    assert.equal((await getCommercialReport(ctx)).total, "0.00");
    assert.equal((await getCommercialReport(ctx)).pending, 1);
  });
  await t.test("cash, transfer and inventory adjustment cannot consume reserved units", async () => {
    await assert.rejects(createSale(staff, await input(5), evidence));
    await assert.rejects(createSale(staff, { ...(await input(5)), method: "CASH", reference: "", received: true }));
    await assert.rejects(
      adjustStock(ctx, {
        productId: product.id,
        delta: -5,
        reason: "Unavailable reserved units",
        requestKey: randomUUID(),
      }),
    );
    await stock(10, 6);
  });
  await t.test("only tenant ADMIN decides; double approval discounts once and audits once", async () => {
    const decision = { id: saleId, decision: "CONFIRMED" };
    await assert.rejects(decideSalePayment(staff, decision));
    await assert.rejects(decideSalePayment({ ...ctx, gym: { ...gym, id: "foreign" } }, decision));
    await Promise.all([decideSalePayment(ctx, decision), decideSalePayment(ctx, decision)]);
    await stock(4, 0);
    assert.equal(await db.inventoryMovement.count({ where: { saleId } }), 1);
    assert.equal(await db.auditLog.count({ where: { entityId: saleId, action: "SALE_CONFIRMED" } }), 1);
    // Creation on a previous day must not backdate the confirmed bank income.
    await db.salePayment.update({ where: { saleId }, data: { createdAt: new Date("2020-01-01T12:00:00Z") } });
    const { getCommercialReport } = await import("../src/services/reports");
    assert.equal((await getCommercialReport(ctx)).transfer, "1.80");
    assert.equal((await getCommercialReport(ctx, "2020-01-01", "2020-01-01")).total, "0.00");
    await assert.rejects(decideSalePayment(ctx, { id: saleId, decision: "REJECTED", reason: "Already approved" }));
  });
  await t.test("rejection releases reservation once without physical movement", async () => {
    const id = await createSale(staff, await input(4), evidence);
    await stock(4, 4);
    await assert.rejects(decideSalePayment(ctx, { id, decision: "REJECTED", reason: "short" }));
    const decision = { id, decision: "REJECTED", reason: "Bank transfer not received" };
    await Promise.all([decideSalePayment(ctx, decision), decideSalePayment(ctx, decision)]);
    await stock(4, 0);
    assert.equal(await db.inventoryMovement.count({ where: { saleId: id } }), 0);
    await assert.rejects(decideSalePayment(ctx, { id, decision: "CONFIRMED" }));
    assert.equal(await db.auditLog.count({ where: { entityId: id, action: "SALE_REJECTED" } }), 1);
  });
  await t.test("concurrent competing reservations cannot oversell", async () => {
    const a = await input(3),
      b = await input(3);
    const results = await Promise.allSettled([createSale(staff, a, evidence), createSale(staff, b, evidence)]);
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    await stock(4, 3);
    const winner = results.find((r) => r.status === "fulfilled")!;
    assert.equal(winner.status, "fulfilled");
    const id = (winner as PromiseFulfilledResult<string>).value;
    const decisions = await Promise.allSettled([
      decideSalePayment(ctx, { id, decision: "CONFIRMED" }),
      decideSalePayment(ctx, { id, decision: "REJECTED", reason: "Concurrent bank review" }),
    ]);
    assert.equal(decisions.filter((r) => r.status === "fulfilled").length, 1);
    const payment = await db.salePayment.findUniqueOrThrow({ where: { saleId: id } });
    await stock(payment.status === "CONFIRMED" ? 1 : 4, 0);
    assert.equal(await db.cashMovement.count({ where: { gymId: gym.id } }), 0);
  });
});
