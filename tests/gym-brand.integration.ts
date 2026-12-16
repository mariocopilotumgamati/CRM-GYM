import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import sharp from "sharp";

test(
  "gym branding persists atomically and remains tenant isolated",
  { skip: !process.env.TEST_DATABASE_URL },
  async (t) => {
    const url = new URL(process.env.TEST_DATABASE_URL!);
    assert.equal(url.hostname, "127.0.0.1");
    assert.equal(url.pathname, "/mastergym_test");
    assert.equal(process.env.DATABASE_URL, process.env.TEST_DATABASE_URL);
    const { getDb } = await import("../src/lib/db");
    const { saveGymBrand, getGymBrand, getGymLogo } = await import("../src/services/gym-brand");
    const db = getDb(),
      gymIds: string[] = [];
    t.after(async () => {
      try {
        const where = { gymId: { in: gymIds } };
        await db.gymLogo.deleteMany({ where });
        await db.auditLog.deleteMany({ where });
        await db.user.deleteMany({ where });
        await db.gym.deleteMany({ where: { id: { in: gymIds } } });
      } finally {
        await db.$disconnect();
      }
    });
    async function fixture() {
      const gym = await db.gym.create({ data: { name: "Original", slug: randomUUID() } });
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
      return { gym, user, sessionId: "test" };
    }
    const a = await fixture(),
      b = await fixture();
    const file = {
      bytes: await sharp({ create: { width: 2, height: 2, channels: 3, background: "red" } })
        .png()
        .toBuffer(),
      mimeType: "image/png",
    };
    const input = { name: "Gym A", primaryColor: "#123456", version: 1, requestKey: randomUUID() };
    await t.test("existing gyms retain fallback and STAFF cannot mutate", async () => {
      assert.deepEqual(await getGymBrand(a), { name: "Original", primaryColor: null, version: 1, logoUrl: null });
      await assert.rejects(getGymLogo(a), { code: "NOT_FOUND" });
      await assert.rejects(saveGymBrand({ ...a, user: { ...a.user, role: "STAFF" } }, input, file), {
        code: "FORBIDDEN",
      });
      assert.equal(await db.auditLog.count({ where: { gymId: a.gym.id } }), 0);
    });
    await t.test("concurrent retries persist logo, name and color once without trusting submitted gymId", async () => {
      await Promise.all([saveGymBrand(a, { ...input, gymId: b.gym.id }, file), saveGymBrand(a, input, file)]);
      const brand = await getGymBrand(a);
      assert.equal(brand.name, "Gym A");
      assert.equal(brand.primaryColor, "#123456");
      assert.equal(brand.version, 2);
      assert.equal(brand.logoUrl, "/api/gym/logo?v=2");
      assert.deepEqual(Buffer.from((await getGymLogo(a)).bytes), file.bytes);
      assert.equal((await getGymBrand(b)).name, "Original");
      await assert.rejects(getGymLogo(b), { code: "NOT_FOUND" });
      const audit = await db.auditLog.findMany({ where: { gymId: a.gym.id, action: "GYM_BRAND_UPDATED" } });
      assert.equal(audit.length, 1);
      assert.equal(audit[0].actorId, a.user.id);
      assert.equal(JSON.stringify(audit[0].metadata).includes(file.bytes.toString("base64")), false);
    });
    await t.test("stale versions, changed retries and invalid files do not persist", async () => {
      await assert.rejects(saveGymBrand(a, { ...input, name: "Changed" }, file), { code: "CONFLICT" });
      await assert.rejects(saveGymBrand(a, { ...input, requestKey: randomUUID() }), { code: "CONFLICT" });
      await assert.rejects(
        saveGymBrand(
          a,
          { ...input, version: 2, requestKey: randomUUID() },
          { bytes: Buffer.from("not an image"), mimeType: "image/png" },
        ),
        { code: "FILE_TYPE" },
      );
      await assert.rejects(
        saveGymBrand(a, { ...input, version: 2, requestKey: randomUUID(), removeLogo: true }, file),
        { code: "LOGO" },
      );
      assert.equal((await getGymBrand(a)).version, 2);
      assert.deepEqual(Buffer.from((await getGymLogo(a)).bytes), file.bytes);
    });
    await t.test("same request key is independent across gyms; removing one logo preserves the other", async () => {
      await saveGymBrand(b, { ...input, name: "Gym B" }, file);
      await saveGymBrand(a, { ...input, version: 2, requestKey: randomUUID(), name: "Renamed" });
      assert.deepEqual(Buffer.from((await getGymLogo(a)).bytes), file.bytes);
      const removal = { ...input, version: 3, requestKey: randomUUID(), removeLogo: true };
      await saveGymBrand(a, removal);
      await saveGymBrand(a, removal);
      await assert.rejects(getGymLogo(a), { code: "NOT_FOUND" });
      assert.equal((await getGymBrand(a)).logoUrl, null);
      assert.deepEqual(Buffer.from((await getGymLogo(b)).bytes), file.bytes);
      assert.equal((await getGymBrand(b)).name, "Gym B");
    });
    await t.test("migration enforces color, MIME and byte limits at database level", async () => {
      await assert.rejects(db.gym.update({ where: { id: a.gym.id }, data: { primaryColor: "red" } }));
      for (const data of [
        { bytes: Buffer.alloc(0), mimeType: "image/png" },
        { bytes: Buffer.alloc(524289), mimeType: "image/png" },
        { bytes: Buffer.from("x"), mimeType: "image/svg+xml" },
      ]) {
        await assert.rejects(db.gymLogo.create({ data: { gymId: a.gym.id, ...data } }));
      }
      assert.equal((await getGymBrand(a)).primaryColor, "#123456");
    });
  },
);
