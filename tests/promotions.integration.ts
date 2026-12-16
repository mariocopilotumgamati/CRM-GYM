import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

test("promotions: server pricing, tenant-scoped administration, membership payments and reporting", async (t) => {
  const url = new URL(process.env.TEST_DATABASE_URL!);
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.pathname, "/mastergym_test");
  assert.equal(process.env.DATABASE_URL, process.env.TEST_DATABASE_URL);
  const { getDb } = await import("../src/lib/db");
  const { savePromotion } = await import("../src/services/promotions");
  const { createSale } = await import("../src/services/inventory");
  const { requestMembership } = await import("../src/services/customers");
  const { recordPayment, decidePayment } = await import("../src/services/payments");
  const { getCommercialReport } = await import("../src/services/reports");
  const { todayGuatemala } = await import("../src/lib/membership-rules");
  const db = getDb();
  t.after(() => db.$disconnect());

  const gym = await db.gym.create({ data: { slug: randomUUID(), name: "Isolated promotions" } });
  const otherGym = await db.gym.create({ data: { slug: randomUUID(), name: "Foreign promotions" } });
  const adminUser = await db.user.create({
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
  // Desde el 14/12/2026 el efectivo exige turno abierto de quien cobra.
  await db.cashShift.create({
    data: { gymId: gym.id, actorId: staffUser.id, opening: "0.00", requestKey: randomUUID() },
  });
  const foreignAdmin = await db.user.create({
    data: {
      gymId: otherGym.id,
      name: "Foreign admin",
      email: "foreign@example.test",
      role: "ADMIN",
      passwordHash: "disabled-test-account",
    },
  });
  const admin = { gym, user: adminUser, sessionId: "test" };
  const staff = { gym, user: staffUser, sessionId: "test" };
  const foreign = { gym: otherGym, user: foreignAdmin, sessionId: "test" };
  const product = await db.product.create({
    data: {
      gymId: gym.id,
      sku: "PROMO",
      name: "Promo product",
      category: "Test",
      cost: "1.00",
      price: "10.00",
      stock: 5,
    },
  });
  const foreignProduct = await db.product.create({
    data: {
      gymId: otherGym.id,
      sku: "FOREIGN",
      name: "Foreign product",
      category: "Test",
      cost: "1.00",
      price: "10.00",
      stock: 5,
    },
  });
  const plan = await db.membershipPlan.create({
    data: { gymId: gym.id, name: "Promo plan", durationDays: 30, price: "30.00" },
  });
  const customer = await db.customer.create({
    data: { gymId: gym.id, code: "PROMO-CUSTOMER", firstName: "Test", lastName: "Member", phone: "55555555" },
  });
  const start = new Date(Date.now() - 60_000);
  const end = new Date(Date.now() + 24 * 60 * 60_000);
  const local = (date: Date) => new Date(date.getTime() - 6 * 60 * 60_000).toISOString().slice(0, 16);
  const promotion = (overrides: Record<string, unknown> = {}) => ({
    requestKey: randomUUID(),
    name: `Promotion ${randomUUID()}`,
    kind: "AMOUNT",
    value: "2.00",
    startsAt: local(start),
    endsAt: local(end),
    isActive: true,
    items: [{ productId: product.id, quantity: 1 }],
    ...overrides,
  });
  let amountPromotionId = "";

  await t.test("only ADMIN creates offers, retries are idempotent, and foreign targets are rejected", async () => {
    const data = promotion();
    await assert.rejects(savePromotion(staff, data), { code: "FORBIDDEN" });
    const id = await savePromotion(admin, data);
    amountPromotionId = id;
    assert.equal(await savePromotion(admin, data), id);
    assert.equal(await db.auditLog.count({ where: { gymId: gym.id, entityId: id, action: "PROMOTION_SAVED" } }), 1);
    await assert.rejects(savePromotion(foreign, promotion({ items: [{ productId: product.id, quantity: 1 }] })));
    await assert.rejects(savePromotion(admin, promotion({ items: [{ productId: foreignProduct.id, quantity: 1 }] })));
  });

  await t.test(
    "POS ignores submitted prices, chooses one best offer and stores exact applied unit prices",
    async () => {
      const percentageId = await savePromotion(admin, promotion({ kind: "PERCENT", value: "10.00" }));
      await assert.rejects(
        createSale(staff, {
          method: "CASH",
          received: true,
          requestKey: randomUUID(),
          expectedTotal: "10.00",
          expectedPromotionId: "",
          items: [{ productId: product.id, quantity: 1, version: product.version }],
        }),
        { code: "QUOTE_CHANGED" },
      );
      assert.equal(await db.sale.count({ where: { gymId: gym.id } }), 0);
      const saleId = await createSale(staff, {
        method: "CASH",
        received: true,
        requestKey: randomUUID(),
        expectedTotal: "8.00",
        expectedPromotionId: amountPromotionId,
        items: [{ productId: product.id, quantity: 1, version: product.version, price: "0.01" }],
      });
      const sale = await db.sale.findFirstOrThrow({
        where: { id: saleId, gymId: gym.id },
        include: { items: true, payment: true },
      });
      assert.equal(sale.total.toFixed(2), "8.00");
      assert.equal(sale.discountAmount.toFixed(2), "2.00");
      assert.equal(sale.promotionId, amountPromotionId);
      assert.notEqual(sale.promotionId, percentageId);
      assert.equal(
        sale.items.reduce((sum, item) => sum + item.quantity, 0),
        1,
      );
      assert.equal(sale.items[0].basePrice.toFixed(2), "10.00");
      assert.equal(sale.items[0].price.toFixed(2), "8.00");
      assert.equal(sale.payment?.amount.toFixed(2), "8.00");
    },
  );

  await t.test(
    "membership retains the offer price and report counts the discount only after confirmed payment",
    async () => {
      const planPromotionId = await savePromotion(
        admin,
        promotion({
          kind: "AMOUNT",
          value: "15.00",
          items: [{ planId: plan.id, quantity: 1 }],
        }),
      );
      const request = {
        customerId: customer.id,
        planId: plan.id,
        startDate: todayGuatemala(),
      };
      await assert.rejects(
        requestMembership(staff, {
          ...request,
          requestKey: randomUUID(),
          expectedTotal: "30.00",
          expectedPromotionId: "",
        }),
        { code: "QUOTE_CHANGED" },
      );
      assert.equal(await db.membership.count({ where: { gymId: gym.id, customerId: customer.id } }), 0);
      const membershipId = await requestMembership(staff, {
        ...request,
        requestKey: randomUUID(),
        expectedTotal: "15.00",
        expectedPromotionId: planPromotionId,
      });
      const membership = await db.membership.findFirstOrThrow({ where: { id: membershipId, gymId: gym.id } });
      assert.equal(membership.basePrice?.toFixed(2), "30.00");
      assert.equal(membership.appliedPrice.toFixed(2), "15.00");
      assert.equal(membership.promotionId, planPromotionId);
      const evidence = { bytes: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), mimeType: "image/png" };
      const paymentId = await recordPayment(
        staff,
        {
          membershipId,
          method: "TRANSFER",
          reference: "bank-promotion",
          requestKey: randomUUID(),
        },
        evidence,
      );
      const report = () => getCommercialReport(admin, todayGuatemala(), todayGuatemala());
      assert.equal((await report()).discounts, "2.00");
      await decidePayment(admin, { id: paymentId, decision: "CONFIRMED" });
      assert.equal((await report()).discounts, "17.00");
    },
  );
});
