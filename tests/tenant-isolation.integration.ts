import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

test(
  "inventory, messages and customer mutations isolate two real gyms",
  { skip: !process.env.TEST_DATABASE_URL },
  async (t) => {
    const url = new URL(process.env.TEST_DATABASE_URL!);
    assert.equal(url.hostname, "127.0.0.1");
    assert.equal(url.pathname, "/mastergym_test");
    assert.equal(process.env.DATABASE_URL, process.env.TEST_DATABASE_URL);
    const { getDb } = await import("../src/lib/db");
    const { saveProduct, adjustStock, createSale, decideSalePayment } = await import("../src/services/inventory");
    const { prepareMessage, messageLink, updateMessage } = await import("../src/services/messages");
    const { archiveCustomer, cancelMembership } = await import("../src/services/customers");
    const db = getDb();
    const gymIds: string[] = [];
    t.after(async () => {
      try {
        const where = { gymId: { in: gymIds } };
        await db.assistedMessage.deleteMany({ where });
        await db.inventoryMovement.deleteMany({ where });
        await db.salePayment.deleteMany({ where });
        await db.saleItem.deleteMany({ where });
        await db.sale.deleteMany({ where });
        await db.product.deleteMany({ where });
        await db.membership.deleteMany({ where });
        await db.membershipPlan.deleteMany({ where });
        await db.customer.deleteMany({ where });
        await db.auditLog.deleteMany({ where });
        await db.user.deleteMany({ where });
        await db.gym.deleteMany({ where: { id: { in: gymIds } } });
      } finally {
        await db.$disconnect();
      }
    });
    async function fixture() {
      const gym = await db.gym.create({ data: { slug: randomUUID(), name: "Isolated tenant test" } });
      gymIds.push(gym.id);
      const user = await db.user.create({
        data: {
          gymId: gym.id,
          name: "Admin",
          email: "admin@example.test",
          role: "ADMIN",
          passwordHash: "disabled-test-account",
        },
      });
      const customer = await db.customer.create({
        data: {
          gymId: gym.id,
          code: "TEST",
          firstName: "Test",
          lastName: "Customer",
          phone: "55555555",
          whatsapp: "50255555555",
          communicationConsent: true,
        },
      });
      const product = await db.product.create({
        data: { gymId: gym.id, sku: "TEST", name: "Test", category: "Test", cost: "0.10", price: "0.30", stock: 10 },
      });
      const plan = await db.membershipPlan.create({
        data: { gymId: gym.id, name: "Test", price: "10", durationDays: 30 },
      });
      const membership = await db.membership.create({
        data: {
          gymId: gym.id,
          customerId: customer.id,
          planId: plan.id,
          planName: plan.name,
          appliedPrice: plan.price,
          startDate: new Date("2026-12-01"),
          endDate: new Date("2026-12-30"),
          requestKey: randomUUID(),
        },
      });
      return { ctx: { gym, user, sessionId: "test" }, customer, product, membership };
    }
    const a = await fixture(),
      b = await fixture();
    const evidence = { bytes: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), mimeType: "image/png" };
    const stockInput = {
      productId: b.product.id,
      delta: 1,
      reason: "Ajuste de prueba aislada",
      requestKey: randomUUID(),
    };
    const movementId = await adjustStock(b.ctx, stockInput);
    const saleInput = {
      method: "TRANSFER",
      reference: "test-bank",
      requestKey: randomUUID(),
      items: [{ productId: b.product.id, quantity: 1, version: 2 }],
    };
    const saleId = await createSale(b.ctx, saleInput, evidence);
    const messageInput = { customerId: b.customer.id, body: "Borrador de prueba", requestKey: randomUUID() };
    const messageId = await prepareMessage(b.ctx, messageInput);
    const snapshot = async () => {
      const where = { gymId: { in: gymIds } },
        orderBy = { id: "asc" as const };
      return Promise.all([
        db.product.findMany({ where, orderBy }),
        db.inventoryMovement.findMany({ where, orderBy }),
        db.sale.findMany({ where, orderBy }),
        db.salePayment.findMany({ where, orderBy }),
        db.saleItem.findMany({ where, orderBy }),
        db.assistedMessage.findMany({ where, orderBy }),
        db.customer.findMany({ where, orderBy }),
        db.membership.findMany({ where, orderBy }),
        db.auditLog.findMany({ where, orderBy }),
      ]);
    };
    await t.test(
      "foreign product ids cannot be edited, adjusted or sold; foreign sales cannot be decided",
      async () => {
        const before = await snapshot();
        await assert.rejects(
          saveProduct(a.ctx, { id: b.product.id, version: 3, name: "Changed", cost: "1", price: "2" }),
          { code: "CONFLICT" },
        );
        await assert.rejects(adjustStock(a.ctx, { ...stockInput, requestKey: randomUUID() }), { code: "CONFLICT" });
        await assert.rejects(
          createSale(
            a.ctx,
            { ...saleInput, requestKey: randomUUID(), items: [{ productId: b.product.id, quantity: 1, version: 3 }] },
            evidence,
          ),
          { code: "CONFLICT" },
        );
        for (const decision of ["CONFIRMED", "REJECTED"]) {
          await assert.rejects(
            decideSalePayment(a.ctx, { id: saleId, decision, reason: "Rechazo de prueba aislada" }),
            { code: "CONFLICT" },
          );
        }
        assert.deepEqual(await snapshot(), before);
      },
    );
    await t.test("foreign customers and messages cannot be prepared, read or updated", async () => {
      const before = await snapshot();
      await assert.rejects(prepareMessage(a.ctx, { ...messageInput, requestKey: randomUUID() }), {
        code: "MESSAGE_UNAVAILABLE",
      });
      await assert.rejects(messageLink(a.ctx, messageId), { code: "MESSAGE_UNAVAILABLE" });
      for (const status of ["MANUAL_REPORTED", "CANCELLED"]) {
        await assert.rejects(updateMessage(a.ctx, { id: messageId, status, acknowledged: true }), {
          code: "MESSAGE_UNAVAILABLE",
        });
      }
      assert.deepEqual(await snapshot(), before);
    });
    await t.test("foreign customer archive and membership cancellation fail without writes or audit", async () => {
      const before = await snapshot();
      await assert.rejects(archiveCustomer(a.ctx, b.customer.id, b.customer.version), { code: "CONFLICT" });
      await assert.rejects(cancelMembership(a.ctx, b.membership.id), { code: "CONFLICT" });
      assert.deepEqual(await snapshot(), before);
    });
    await t.test("Zod rejects empty ids and invalid archive versions before any writes", async () => {
      const before = await snapshot();
      await assert.rejects(archiveCustomer(a.ctx, "", 1), { name: "ZodError" });
      for (const version of [0, -1, 1.5, NaN, Infinity]) {
        await assert.rejects(archiveCustomer(a.ctx, a.customer.id, version), { name: "ZodError" });
      }
      await assert.rejects(cancelMembership(a.ctx, ""), { name: "ZodError" });
      assert.deepEqual(await snapshot(), before);
    });
    await t.test("foreign request keys never return another gym's row; unique collisions roll back", async () => {
      const before = await snapshot();
      // The existing schema keeps requestKey globally unique. A tenant-scoped lookup
      // misses the foreign row; the unique constraint rejects creation atomically.
      await assert.rejects(adjustStock(a.ctx, { ...stockInput, productId: a.product.id }), { code: "P2002" });
      await assert.rejects(
        createSale(a.ctx, { ...saleInput, items: [{ productId: a.product.id, quantity: 1, version: 1 }] }, evidence),
        { code: "P2002" },
      );
      await assert.rejects(prepareMessage(a.ctx, { ...messageInput, customerId: a.customer.id }), { code: "P2002" });
      assert.deepEqual(await snapshot(), before);
      assert.equal(await adjustStock(b.ctx, stockInput), movementId);
      assert.equal(await createSale(b.ctx, saleInput, evidence), saleId);
      assert.equal(await prepareMessage(b.ctx, messageInput), messageId);
      assert.deepEqual(await snapshot(), before);
    });
    await t.test("same-gym mutations still persist and audit once", async () => {
      await updateMessage(b.ctx, { id: messageId, status: "CANCELLED", acknowledged: true });
      await updateMessage(b.ctx, { id: messageId, status: "CANCELLED", acknowledged: true });
      await cancelMembership(b.ctx, b.membership.id);
      await archiveCustomer(b.ctx, b.customer.id, b.customer.version);
      assert.equal((await db.assistedMessage.findUniqueOrThrow({ where: { id: messageId } })).status, "CANCELLED");
      assert.equal((await db.membership.findUniqueOrThrow({ where: { id: b.membership.id } })).status, "CANCELLED");
      assert.equal((await db.customer.findUniqueOrThrow({ where: { id: b.customer.id } })).isActive, false);
      for (const action of ["MESSAGE_CANCELLED", "MEMBERSHIP_CANCELLED", "CUSTOMER_ARCHIVED"]) {
        assert.equal(await db.auditLog.count({ where: { gymId: b.ctx.gym.id, action } }), 1);
      }
    });
  },
);
