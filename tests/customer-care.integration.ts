import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
test("customer care: paid freeze, revocation, isolation and private photo", async (t) => {
  const url = new URL(process.env.TEST_DATABASE_URL!);
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.pathname, "/mastergym_test");
  assert.equal(process.env.DATABASE_URL, process.env.TEST_DATABASE_URL);
  const { getDb } = await import("../src/lib/db");
  const db = getDb();
  t.after(() => db.$disconnect());
  const { changeMembershipState, saveCustomerPhoto } = await import("../src/services/customer-care");
  const { recordPayment } = await import("../src/services/payments");
  const { registerAccess } = await import("../src/services/access");
  const { todayGuatemala } = await import("../src/lib/membership-rules");
  const gym = await db.gym.create({ data: { slug: randomUUID(), name: "Care test" } });
  const user = await db.user.create({
    data: { gymId: gym.id, name: "Test", email: "test@example.test", role: "ADMIN", passwordHash: "disabled" },
  });
  const ctx = { gym, user, sessionId: "test" };
  await db.cashShift.create({ data: { gymId: gym.id, actorId: user.id, opening: "0.00", requestKey: randomUUID() } });
  const customer = await db.customer.create({
    data: {
      gymId: gym.id,
      code: randomUUID().slice(0, 20).toUpperCase(),
      firstName: "Test",
      lastName: "Customer",
      phone: "55555555",
    },
  });
  const plan = await db.membershipPlan.create({ data: { gymId: gym.id, name: "Test", price: "10", durationDays: 30 } });
  const membership = await db.membership.create({
    data: {
      gymId: gym.id,
      customerId: customer.id,
      planId: plan.id,
      planName: plan.name,
      appliedPrice: "10",
      startDate: new Date(todayGuatemala()),
      endDate: new Date(new Date(todayGuatemala()).getTime() + 29 * 86400000),
      requestKey: randomUUID(),
    },
  });
  const request = {
    id: membership.id,
    version: 0,
    operation: "FREEZE",
    reason: "Pausa solicitada por el cliente",
    requestKey: randomUUID(),
  };
  await t.test("pending unpaid cannot freeze; only ADMIN and same gym", async () => {
    await assert.rejects(changeMembershipState(ctx, request));
    await assert.rejects(changeMembershipState({ ...ctx, user: { ...user, role: "STAFF" } }, request), {
      code: "FORBIDDEN",
    });
    await assert.rejects(changeMembershipState({ ...ctx, gym: { ...gym, id: "foreign" } }, request));
  });
  await recordPayment(ctx, { membershipId: membership.id, method: "CASH", requestKey: randomUUID() });
  await t.test("idempotent freeze blocks access; resume preserves dates and payment", async () => {
    await Promise.all([changeMembershipState(ctx, request), changeMembershipState(ctx, request)]);
    assert.equal(await db.membershipStateEvent.count({ where: { membershipId: membership.id } }), 1);
    const access = () => registerAccess(ctx, { source: "MANUAL", value: customer.code, requestKey: randomUUID() });
    assert.equal((await access()).allowed, false);
    await assert.rejects(changeMembershipState(ctx, { ...request, requestKey: randomUUID() }));
    await changeMembershipState(ctx, { ...request, operation: "RESUME", version: 1, requestKey: randomUUID() });
    assert.equal((await access()).allowed, true);
    const result = await db.membership.findUniqueOrThrow({ where: { id: membership.id } });
    assert.equal(result.endDate.toISOString(), membership.endDate.toISOString());
    assert.equal(await db.payment.count({ where: { membershipId: membership.id, status: "CONFIRMED" } }), 1);
  });
  await t.test("photo type, size, stale version, tenant and removal", async () => {
    const png = { bytes: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), mimeType: "image/png" };
    await assert.rejects(
      saveCustomerPhoto(ctx, { id: customer.id, version: 1 }, { ...png, mimeType: "image/svg+xml" }),
    );
    await assert.rejects(
      saveCustomerPhoto({ ...ctx, gym: { ...gym, id: "foreign" } }, { id: customer.id, version: 1 }, png),
    );
    await saveCustomerPhoto(ctx, { id: customer.id, version: 1 }, png);
    await assert.rejects(saveCustomerPhoto(ctx, { id: customer.id, version: 1 }, png));
    assert.equal(await db.customerPhoto.count({ where: { customerId: customer.id } }), 1);
    await saveCustomerPhoto(ctx, { id: customer.id, version: 2, remove: true });
    assert.equal(await db.customerPhoto.count({ where: { customerId: customer.id } }), 0);
  });
});
