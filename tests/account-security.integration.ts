import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
test("account security: current password, single use recovery and session revocation", async (t) => {
  const url = new URL(process.env.TEST_DATABASE_URL!);
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.pathname, "/mastergym_test");
  assert.equal(process.env.DATABASE_URL, process.env.TEST_DATABASE_URL);
  const { getDb } = await import("../src/lib/db");
  const db = getDb();
  t.after(() => db.$disconnect());
  const { hashPassword, verifyPassword } = await import("../src/lib/security/password");
  const { updateOwnSecurity, recoverAccount } = await import("../src/services/account-security");
  const gym = await db.gym.create({ data: { slug: randomUUID(), name: "Account test" } });
  const password = randomUUID();
  const user = await db.user.create({
    data: {
      gymId: gym.id,
      name: "Test",
      email: "test@example.test",
      role: "STAFF",
      passwordHash: await hashPassword(password),
    },
  });
  const session = await db.session.create({
    data: {
      gymId: gym.id,
      userId: user.id,
      tokenHash: randomUUID().replaceAll("-", "").repeat(2),
      expiresAt: new Date(Date.now() + 60000),
    },
  });
  const ctx = { gym, user, sessionId: session.id };
  await assert.rejects(updateOwnSecurity(ctx, { mode: "codes", currentPassword: "wrong" }), {
    code: "INVALID_CREDENTIALS",
  });
  const { codes } = await updateOwnSecurity(ctx, { mode: "codes", currentPassword: password });
  assert.equal(codes.length, 5);
  assert.equal(await db.recoveryCode.count({ where: { userId: user.id } }), 5);
  const newPassword = randomUUID();
  const input = { email: user.email, code: codes[0], newPassword };
  await assert.rejects(recoverAccount({ ...input, gymSlug: "other" }));
  const results = await Promise.allSettled([recoverAccount(input), recoverAccount(input)]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(await db.session.count({ where: { userId: user.id } }), 0);
  assert.equal(await db.recoveryCode.count({ where: { userId: user.id } }), 0);
  assert.equal(
    await verifyPassword(newPassword, (await db.user.findUniqueOrThrow({ where: { id: user.id } })).passwordHash),
    true,
  );
  await assert.rejects(updateOwnSecurity(ctx, { mode: "codes", currentPassword: newPassword }), {
    code: "INVALID_CREDENTIALS",
  });
  const s = await db.session.create({
    data: {
      gymId: gym.id,
      userId: user.id,
      tokenHash: randomUUID().replaceAll("-", "").repeat(2),
      expiresAt: new Date(Date.now() + 60000),
    },
  });
  await updateOwnSecurity(
    { ...ctx, sessionId: s.id },
    { mode: "password", currentPassword: newPassword, newPassword: randomUUID() },
  );
  assert.equal(await db.session.count({ where: { userId: user.id } }), 0);
});
