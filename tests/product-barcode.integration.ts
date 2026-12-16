import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

test(
  "product barcodes: exact server lookup, tenant isolation and unchanged stock rules",
  { skip: !process.env.TEST_DATABASE_URL },
  async (t) => {
    const url = new URL(process.env.TEST_DATABASE_URL!);
    assert.equal(url.hostname, "127.0.0.1");
    assert.equal(url.pathname, "/mastergym_test");
    assert.equal(process.env.DATABASE_URL, process.env.TEST_DATABASE_URL);
    const { getDb } = await import("../src/lib/db");
    const db = getDb();
    const { saveProduct, lookupProduct, getProductLabel, createSale, adjustStock } =
      await import("../src/services/inventory");
    const gymIds: string[] = [];
    t.after(async () => {
      try {
        const where = { gymId: { in: gymIds } };
        await db.inventoryMovement.deleteMany({ where });
        await db.salePayment.deleteMany({ where });
        await db.cashShift.deleteMany({ where });
        await db.saleItem.deleteMany({ where });
        await db.sale.deleteMany({ where });
        await db.product.deleteMany({ where });
        await db.auditLog.deleteMany({ where });
        await db.user.deleteMany({ where });
        await db.gym.deleteMany({ where: { id: { in: gymIds } } });
      } finally {
        await db.$disconnect();
      }
    });
    async function fixture() {
      const gym = await db.gym.create({ data: { slug: randomUUID(), name: "Barcode test" } });
      gymIds.push(gym.id);
      const user = await db.user.create({
        data: {
          gymId: gym.id,
          name: "Admin",
          email: "admin@example.test",
          role: "ADMIN",
          passwordHash: "disabled-test",
        },
      });
      await db.cashShift.create({
        data: { gymId: gym.id, actorId: user.id, opening: "0.00", requestKey: randomUUID() },
      });
      return { gym, user, sessionId: "test" };
    }
    const a = await fixture(),
      b = await fixture(),
      staff = { ...a, user: { ...a.user, role: "STAFF" as const } };
    const fields = {
      name: "ZZZ Target",
      sku: "Case-SKU",
      barcode: "00012345",
      category: "Test",
      cost: "0.10",
      price: "0.30",
      initialStock: 5,
    };
    const id = await saveProduct(a, fields);
    await t.test("barcode is optional, unique per gym and never replaces SKU", async () => {
      await assert.rejects(saveProduct(staff, { ...fields, sku: "staff" }), { code: "FORBIDDEN" });
      await assert.rejects(saveProduct(a, { ...fields, sku: "duplicate" }), { code: "P2002" });
      await saveProduct(b, fields);
      await saveProduct(a, { ...fields, sku: "EMPTY1", barcode: "", initialStock: 0 });
      await saveProduct(a, { ...fields, sku: "EMPTY2", barcode: "", initialStock: 0 });
      assert.equal((await db.product.findUniqueOrThrow({ where: { id } })).sku, fields.sku.toUpperCase());
      await saveProduct(a, { ...fields, id, sku: "Case-SKU", version: 1, barcode: undefined });
      assert.equal((await db.product.findUniqueOrThrow({ where: { id } })).barcode, fields.barcode);
    });
    await t.test("exact lookup reaches beyond 500 products and exposes no costs", async () => {
      await db.product.createMany({
        data: Array.from({ length: 501 }, (_, i) => ({
          gymId: a.gym.id,
          sku: `BULK-${i}`,
          name: `A ${i}`,
          category: "Test",
          cost: "0.10",
          price: "0.30",
          stock: 1,
        })),
      });
      const initial = await db.product.findMany({
        where: { gymId: a.gym.id },
        orderBy: { name: "asc" },
        take: 500,
        select: { id: true },
      });
      assert.ok(!initial.some((p) => p.id === id));
      const p = await lookupProduct(staff, { code: fields.barcode });
      assert.equal(p.id, id);
      assert.equal(p.price, "0.30");
      assert.equal("cost" in p, false);
      assert.equal((await lookupProduct(staff, { code: "Case-SKU" })).id, id);
      for (const code of ["Case", "case-sku", "12345", "000123"]) {
        await assert.rejects(lookupProduct(a, { code }), { code: "NOT_FOUND" });
      }
      await assert.rejects(lookupProduct(staff, { code: fields.barcode, purpose: "stock" }), { code: "FORBIDDEN" });
    });
    await t.test("foreign codes/ids and ambiguous barcode versus SKU are rejected", async () => {
      const foreign = await saveProduct(b, { ...fields, sku: "FOREIGN", barcode: "ONLY-B" });
      await assert.rejects(lookupProduct(a, { code: "ONLY-B", gymId: b.gym.id }), { code: "NOT_FOUND" });
      await assert.rejects(getProductLabel(a, foreign), { code: "NOT_FOUND" });
      await assert.rejects(getProductLabel(staff, id), { code: "FORBIDDEN" });
      await assert.rejects(saveProduct(a, { ...fields, id: foreign, version: 1 }), { code: "CONFLICT" });
      const collision = await saveProduct(a, { ...fields, sku: fields.barcode, barcode: "DIFFERENT" });
      await assert.rejects(lookupProduct(a, { code: fields.barcode }), { code: "AMBIGUOUS_CODE" });
      await db.product.update({ where: { id: collision, gymId: a.gym.id }, data: { sku: "NO-COLLISION" } });
    });
    await t.test(
      "scanner result still requires available stock and confirmed cash; retries discount once",
      async () => {
        const p = await lookupProduct(a, { code: fields.barcode });
        const input = {
          requestKey: randomUUID(),
          received: true,
          items: [{ productId: p.id, quantity: 2, version: p.version }],
        };
        await assert.rejects(createSale(a, { ...input, received: false }), { code: "CASH_REQUIRED" });
        const sale = await createSale(a, input);
        assert.equal(await createSale(a, input), sale);
        assert.equal((await db.product.findUniqueOrThrow({ where: { id } })).stock, 3);
        assert.equal((await db.sale.findUniqueOrThrow({ where: { id: sale } })).total.toFixed(2), "0.60");
        const movement = { productId: id, delta: 1, reason: "Barcode isolated adjustment", requestKey: randomUUID() };
        assert.equal(await adjustStock(a, movement), await adjustStock(a, movement));
        assert.equal((await db.product.findUniqueOrThrow({ where: { id } })).stock, 4);
      },
    );
    await t.test("inactive and reserved products cannot enter sale; stock lookup can prepare adjustment", async () => {
      await db.product.update({ where: { id, gymId: a.gym.id }, data: { reservedStock: 4 } });
      await assert.rejects(lookupProduct(a, { code: fields.barcode }), { code: "NO_STOCK" });
      assert.equal((await lookupProduct(a, { code: fields.barcode, purpose: "stock" })).stock, 0);
      await db.product.update({ where: { id, gymId: a.gym.id }, data: { isActive: false } });
      await assert.rejects(lookupProduct(a, { code: fields.barcode }), { code: "INACTIVE_PRODUCT" });
      assert.equal((await lookupProduct(a, { code: fields.barcode, purpose: "stock" })).id, id);
      const before = await db.product.findUniqueOrThrow({ where: { id } });
      await saveProduct(a, { ...fields, id, sku: before.sku, version: before.version, barcode: "", isActive: false });
      const after = await db.product.findUniqueOrThrow({ where: { id } });
      assert.equal(after.sku, before.sku);
      assert.equal(after.barcode, null);
      await assert.rejects(getProductLabel(a, id), { code: "NOT_FOUND" });
    });
  },
);
