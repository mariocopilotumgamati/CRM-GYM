import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
test("passkey ceremony expiry, one use, tenant and license enforcement", async (t) => {
  const url = new URL(process.env.TEST_DATABASE_URL!);
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.pathname, "/mastergym_test");
  assert.equal(process.env.DATABASE_URL, process.env.TEST_DATABASE_URL);
  const { getDb } = await import("../src/lib/db");
  const db = getDb();
  t.after(() => db.$disconnect());
  const { startPasskey, finishPasskey, revokePasskey } = await import("../src/services/passkeys");
  const { hashPassword } = await import("../src/lib/security/password");
  const { authenticate } = await import("../src/lib/auth/service");
  const { resolveSessionToken } = await import("../src/lib/auth/resolver");
  const gym = await db.gym.create({
    data: { slug: randomUUID(), name: "Passkey test", licenseUntil: new Date(Date.now() + 60000) },
  });
  const password = randomUUID();
  const user = await db.user.create({
    data: {
      gymId: gym.id,
      name: "Test",
      email: "test@example.test",
      role: "ADMIN",
      passwordHash: await hashPassword(password),
    },
  });
  const session = await authenticate({ gymSlug: gym.slug, email: user.email, password });
  const ctx = await resolveSessionToken(session.token);
  assert.ok(ctx);
  const { binding } = await startPasskey({ kind: "REGISTER", password, name: "Virtual" }, ctx);
  await assert.rejects(finishPasskey(binding, {}, { ...ctx, gym: { ...ctx.gym, id: "foreign" } }));
  await assert.rejects(finishPasskey(binding, {}, ctx));
  // Ingresar no declara gimnasio: el desafío nace sin él.
  const second = await startPasskey({ kind: "LOGIN" }, undefined, "203.0.113.7");
  assert.equal((await db.passkeyChallenge.findFirstOrThrow({ where: { userId: null } })).gymId, null);
  await db.passkeyChallenge.updateMany({ where: { userId: null }, data: { expiresAt: new Date(0) } });
  await assert.rejects(finishPasskey(second.binding, {}));
  const id = randomBytes(32).toString("base64url");
  await db.passkey.create({
    data: { id, gymId: gym.id, userId: user.id, name: "Fixture", publicKey: new Uint8Array([1]), counter: 0 },
  });
  await assert.rejects(revokePasskey({ ...ctx, gym: { ...ctx.gym, id: "foreign" } }, id));
  await revokePasskey(ctx, id);
  assert.equal(await db.passkey.count({ where: { id } }), 0);
  await db.gym.update({ where: { id: gym.id }, data: { licenseUntil: new Date(0) } });
  assert.equal(await resolveSessionToken(session.token), null);
  await assert.rejects(authenticate({ gymSlug: gym.slug, email: user.email, password }));
  // Más de 30 ceremonias por IP en la ventana se rechazan.
  for (let i = 0; i < 30; i++) await startPasskey({ kind: "LOGIN" }, undefined, "203.0.113.9");
  await assert.rejects(startPasskey({ kind: "LOGIN" }, undefined, "203.0.113.9"), { code: "RATE_LIMIT" });
  await db.gym.update({ where: { id: gym.id }, data: { licenseUntil: new Date(Date.now() + 60000) } });
  assert.ok(await resolveSessionToken(session.token));
  await db.gym.update({ where: { id: gym.id }, data: { isActive: false } });
  assert.equal(await resolveSessionToken(session.token), null);
});
